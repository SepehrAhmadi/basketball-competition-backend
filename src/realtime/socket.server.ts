import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import corsOptions from "../config/corsOptions.ts";
import { createModuleLogger } from "../logger/logger.ts";
import {
  getBearerToken,
  verifyAccessToken,
} from "../middleware/auth/accessToken.utils.ts";
import { expandPermissions } from "../shared/permissions/legacy.permissions.ts";
import type { AdminLevel } from "../prisma/generated/prisma/enums.ts";
import {
  ADMIN_ALL_ROOM,
  gameRoom,
  getAdminRoomsForSession,
  LIVE_GAMES_ROOM,
  userRoom,
} from "./realtime.rooms.ts";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from "./realtime.types.ts";

export type TypedIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

let io: TypedIOServer | null = null;
const socketLogger = createModuleLogger("socket");

function extractHandshakeToken(
  auth: Record<string, unknown> | undefined,
  authHeader: string | undefined,
): string | null {
  const fromAuth = typeof auth?.token === "string" ? auth.token.trim() : "";
  if (fromAuth) {
    return fromAuth.startsWith("Bearer ") ? fromAuth.slice(7).trim() : fromAuth;
  }
  return getBearerToken(authHeader);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function initSocket(httpServer: HttpServer): TypedIOServer {
  if (io) return io;

  const instance: TypedIOServer = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOptions.origin,
      credentials: corsOptions.credentials,
      optionsSuccessStatus: corsOptions.optionsSuccessStatus,
    },
  });

  // Optional JWT authentication at handshake (mirrors optionalJWT on public game routes):
  // - No token => guest connection (allowed to subscribe to public live-game rooms only)
  // - Valid token => authenticated user (auto-joined to personal + admin permission rooms)
  // - Invalid/expired token => rejected with UNAUTHORIZED so client refreshes token
  instance.use((socket, next) => {
    const token = extractHandshakeToken(
      socket.handshake.auth,
      socket.handshake.headers.authorization,
    );

    if (!token) {
      socket.data.user = null;
      return next();
    }

    try {
      const decoded = verifyAccessToken(token);
      socket.data.user = {
        userId: decoded.userId,
        roles: decoded.roles,
        adminLevel: decoded.adminLevel,
        permissions: expandPermissions(decoded.permissions),
      };
      return next();
    } catch (err) {
      socketLogger.warn(
        { err, socketId: socket.id },
        "Socket handshake authentication failed",
      );
      return next(new Error("UNAUTHORIZED"));
    }
  });

  instance.on("connection", (socket) => {
    const user = socket.data.user;

    if (user) {
      void socket.join(userRoom(user.userId));
      const adminRooms = getAdminRoomsForSession(
        user.adminLevel,
        user.permissions,
      );
      if (adminRooms.length > 0) {
        void socket.join(adminRooms);
      }
    }

    socket.on("game:subscribe", (gameId, ack) => {
      if (!isPositiveInt(gameId)) {
        ack?.({ ok: false, error: "INVALID_GAME_ID" });
        return;
      }
      void socket.join(gameRoom(gameId));
      ack?.({ ok: true });
    });

    socket.on("game:unsubscribe", (gameId) => {
      if (!isPositiveInt(gameId)) return;
      void socket.leave(gameRoom(gameId));
    });

    socket.on("live-games:subscribe", (ack) => {
      void socket.join(LIVE_GAMES_ROOM);
      ack?.({ ok: true });
    });

    socket.on("live-games:unsubscribe", () => {
      void socket.leave(LIVE_GAMES_ROOM);
    });

    socket.on("error", (err) => {
      socketLogger.error({ err, socketId: socket.id }, "Socket error");
    });
  });

  io = instance;
  return instance;
}

/**
 * Fail-safe accessor: returns null when Socket.IO has not been initialized
 * (e.g., in supertest / unit tests that import app.ts directly).
 */
export function getIO(): TypedIOServer | null {
  return io;
}

export async function closeSocket(): Promise<void> {
  if (!io) return;
  const current = io;
  io = null;
  await new Promise<void>((resolve) => {
    current.close(() => resolve());
  });
}

/**
 * Re-synchronizes all active sockets of a user when their admin level or
 * permissions change (so they immediately stop/start receiving permission-scoped
 * admin notifications without waiting for JWT expiration).
 */
export async function syncAdminSocketRooms(
  userId: number,
  adminLevel: AdminLevel | null,
  rawPermissions: readonly string[],
): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    const sockets = await server.in(userRoom(userId)).fetchSockets();
    const nextAdminRooms = new Set(
      getAdminRoomsForSession(adminLevel, rawPermissions),
    );
    const expanded = expandPermissions(rawPermissions);

    for (const socket of sockets) {
      if (socket.data.user) {
        socket.data.user.adminLevel = adminLevel;
        socket.data.user.permissions = expanded;
      }

      for (const room of socket.rooms) {
        if (
          (room === ADMIN_ALL_ROOM || room.startsWith("admin:perm:")) &&
          !nextAdminRooms.has(room)
        ) {
          socket.leave(room);
        }
      }

      for (const room of nextAdminRooms) {
        if (!socket.rooms.has(room)) {
          socket.join(room);
        }
      }
    }
  } catch (err) {
    socketLogger.error({ err, userId }, "syncAdminSocketRooms failed");
  }
}

/**
 * Disconnects all active sockets for a user (e.g. when suspended or deleted).
 */
export async function disconnectUserSockets(userId: number): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    server.in(userRoom(userId)).disconnectSockets(true);
  } catch (err) {
    socketLogger.error({ err, userId }, "disconnectUserSockets failed");
  }
}
