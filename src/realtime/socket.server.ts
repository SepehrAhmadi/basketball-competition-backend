import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";
import prisma from "../config/db.config.ts";
import corsOptions from "../config/corsOptions.ts";
import { createModuleLogger } from "../logger/logger.ts";
import {
  getBearerToken,
  verifyAccessToken,
} from "../middleware/auth/accessToken.utils.ts";
import {
  loadOrganizerMembership,
  parseOrganizerIdHeader,
  resolveMemberRolesAndPermissions,
} from "../authz/organizer-context.ts";
import {
  loadPlatformAdminRecord,
  resolvePlatformRolesAndPermissions,
} from "../authz/platform-admin-context.ts";
import { expandPermissions } from "../shared/permissions/legacy.permissions.ts";
import type { AdminLevel } from "../prisma/generated/prisma/enums.ts";
import {
  ADMIN_ALL_ROOM,
  gameRoom,
  getAdminRoomsForSession,
  getOrganizerRoomsForSession,
  getPlatformRoomsForSession,
  isOrganizerRoom,
  isPlatformRoom,
  LIVE_GAMES_ROOM,
  userRoom,
} from "./realtime.rooms.ts";
import { isEditionPubliclyVisible } from "../modules/leagues/editions/lib/league-edition.visibility.ts";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
  SocketOrganizerData,
  SocketPlatformAdminData,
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

function extractHandshakeOrganizerId(
  auth: Record<string, unknown> | undefined,
  organizerHeader: string | string[] | undefined,
): number | null {
  const fromAuth = auth?.organizerId;
  if (typeof fromAuth === "number") {
    return Number.isSafeInteger(fromAuth) && fromAuth > 0 ? fromAuth : null;
  }
  if (typeof fromAuth === "string") {
    return parseOrganizerIdHeader(fromAuth);
  }
  const rawHeader = Array.isArray(organizerHeader)
    ? organizerHeader[0]
    : organizerHeader;
  return parseOrganizerIdHeader(rawHeader);
}

async function resolveSocketOrganizerSession(
  organizerId: number,
  userId: number,
): Promise<SocketOrganizerData | null> {
  const membership = await loadOrganizerMembership(organizerId, userId);
  if (
    !membership ||
    membership.user.status !== "ACTIVE" ||
    membership.status !== "ACTIVE" ||
    membership.organizer.status !== "ACTIVE"
  ) {
    return null;
  }
  const { permissions } = resolveMemberRolesAndPermissions(
    membership.isOwner,
    membership.roles,
  );
  return {
    organizerId: membership.organizer.id,
    isOwner: membership.isOwner,
    permissions,
  };
}

async function resolveSocketPlatformSession(
  userId: number,
): Promise<SocketPlatformAdminData | null> {
  const record = await loadPlatformAdminRecord(userId);
  if (!record || record.user.status !== "ACTIVE" || record.status !== "ACTIVE") {
    return null;
  }
  const { permissions } = resolvePlatformRolesAndPermissions(
    record.isSuperAdmin,
    record.roles,
  );
  return {
    platformAdminId: record.id,
    isSuperAdmin: record.isSuperAdmin,
    permissions,
  };
}

async function leaveAllOrganizerRooms(socket: {
  rooms: Set<string>;
  leave: (room: string) => unknown;
}): Promise<void> {
  const leaves: unknown[] = [];
  for (const room of socket.rooms) {
    if (isOrganizerRoom(room)) {
      leaves.push(socket.leave(room));
    }
  }
  if (leaves.length > 0) {
    await Promise.all(leaves);
  }
}

async function canSubscribeToGame(
  socket: { data: SocketData },
  gameId: number,
): Promise<boolean> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      leagueEdition: {
        select: {
          organizerId: true,
          status: true,
          series: { select: { status: true } },
          organizer: { select: { status: true } },
        },
      },
    },
  });
  if (!game) return false;
  if (isEditionPubliclyVisible(game.leagueEdition)) return true;
  if (socket.data.platformAdmin) return true;
  if (socket.data.user?.adminLevel) return true;
  if (socket.data.organizer?.organizerId === game.leagueEdition.organizerId) {
    return true;
  }
  return false;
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
  // - Valid token => authenticated user (auto-joined to personal + admin/ops/organizer rooms)
  // - Invalid/expired token => rejected with UNAUTHORIZED so client refreshes token
  instance.use(async (socket, next) => {
    socket.data.organizer = null;
    socket.data.platformAdmin = null;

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
      const dbUser = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { status: true },
      });
      if (!dbUser || dbUser.status !== "ACTIVE") {
        return next(new Error("UNAUTHORIZED"));
      }
      socket.data.user = {
        userId: decoded.userId,
        roles: decoded.roles,
        adminLevel: decoded.adminLevel,
        permissions: expandPermissions(decoded.permissions),
      };
    } catch (err) {
      socketLogger.warn(
        { err, socketId: socket.id },
        "Socket handshake authentication failed",
      );
      return next(new Error("UNAUTHORIZED"));
    }

    try {
      socket.data.platformAdmin = await resolveSocketPlatformSession(
        socket.data.user.userId,
      );
    } catch (err) {
      socketLogger.warn(
        { err, socketId: socket.id, userId: socket.data.user.userId },
        "Socket handshake platform admin context lookup failed",
      );
      socket.data.platformAdmin = null;
    }

    const requestedOrgId = extractHandshakeOrganizerId(
      socket.handshake.auth,
      socket.handshake.headers["x-organizer-id"],
    );
    if (requestedOrgId !== null) {
      try {
        const session = await resolveSocketOrganizerSession(
          requestedOrgId,
          socket.data.user.userId,
        );
        if (!session) {
          socketLogger.warn(
            {
              socketId: socket.id,
              userId: socket.data.user.userId,
              organizerId: requestedOrgId,
            },
            "Socket handshake organizer context rejected",
          );
          socket.data.organizer = null;
        } else {
          socket.data.organizer = session;
        }
      } catch (err) {
        socketLogger.warn(
          {
            err,
            socketId: socket.id,
            userId: socket.data.user.userId,
            organizerId: requestedOrgId,
          },
          "Socket handshake organizer context lookup failed",
        );
        socket.data.organizer = null;
      }
    }

    return next();
  });

  instance.on("connection", async (socket) => {
    const user = socket.data.user;
    let organizerSubSeq = 0;

    if (user) {
      await socket.join(userRoom(user.userId));
      const adminRooms = getAdminRoomsForSession(
        user.adminLevel,
        user.permissions,
      );
      if (adminRooms.length > 0) {
        await socket.join(adminRooms);
      }

      if (socket.data.platformAdmin) {
        const platformRooms = getPlatformRoomsForSession(
          socket.data.platformAdmin.isSuperAdmin,
          socket.data.platformAdmin.permissions,
        );
        if (platformRooms.length > 0) {
          await socket.join(platformRooms);
        }
      }

      if (socket.data.organizer) {
        const organizerRooms = getOrganizerRoomsForSession(
          socket.data.organizer.organizerId,
          socket.data.organizer.isOwner,
          socket.data.organizer.permissions,
        );
        if (organizerRooms.length > 0) {
          await socket.join(organizerRooms);
        }
      }
    }

    socket.on("game:subscribe", async (gameId, ack) => {
      if (!isPositiveInt(gameId)) {
        ack?.({ ok: false, error: "INVALID_GAME_ID" });
        return;
      }
      try {
        const allowed = await canSubscribeToGame(socket, gameId);
        if (!allowed) {
          ack?.({ ok: false, error: "FORBIDDEN" });
          return;
        }
        if (!socket.connected) return;
        await socket.join(gameRoom(gameId));
        ack?.({ ok: true });
      } catch (err) {
        socketLogger.error({ err, socketId: socket.id, gameId }, "game:subscribe failed");
        ack?.({ ok: false, error: "INTERNAL_ERROR" });
      }
    });

    socket.on("game:unsubscribe", (gameId) => {
      if (!isPositiveInt(gameId)) return;
      void socket.leave(gameRoom(gameId));
    });

    socket.on("live-games:subscribe", async (ack) => {
      await socket.join(LIVE_GAMES_ROOM);
      ack?.({ ok: true });
    });

    socket.on("live-games:unsubscribe", () => {
      void socket.leave(LIVE_GAMES_ROOM);
    });

    socket.on("organizer:subscribe", async (organizerId, ack) => {
      if (!socket.data.user) {
        ack?.({ ok: false, error: "UNAUTHORIZED" });
        return;
      }
      if (!isPositiveInt(organizerId)) {
        ack?.({ ok: false, error: "INVALID_ORGANIZER_ID" });
        return;
      }

      const seq = ++organizerSubSeq;
      await leaveAllOrganizerRooms(socket);
      try {
        const session = await resolveSocketOrganizerSession(
          organizerId,
          socket.data.user.userId,
        );
        if (!socket.connected || seq !== organizerSubSeq) {
          return;
        }
        if (!session) {
          socket.data.organizer = null;
          ack?.({ ok: false, error: "FORBIDDEN" });
          return;
        }
        await leaveAllOrganizerRooms(socket);
        if (!socket.connected || seq !== organizerSubSeq) {
          return;
        }
        socket.data.organizer = session;
        const rooms = getOrganizerRoomsForSession(
          session.organizerId,
          session.isOwner,
          session.permissions,
        );
        if (rooms.length > 0) {
          await socket.join(rooms);
        }
        ack?.({ ok: true });
      } catch (err) {
        if (seq !== organizerSubSeq) return;
        socketLogger.error(
          { err, socketId: socket.id, userId: socket.data.user.userId, organizerId },
          "organizer:subscribe failed",
        );
        socket.data.organizer = null;
        ack?.({ ok: false, error: "INTERNAL_ERROR" });
      }
    });

    socket.on("organizer:unsubscribe", async (ack) => {
      ++organizerSubSeq;
      await leaveAllOrganizerRooms(socket);
      socket.data.organizer = null;
      ack?.({ ok: true });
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
 * Re-synchronizes all active sockets of a user currently subscribed to `organizerId`
 * directly against DB state (roles, suspension, removal, ownership transfer).
 */
export async function syncOrganizerSocketRooms(
  organizerId: number,
  userId: number,
): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    const sockets = await server.in(userRoom(userId)).fetchSockets();
    const targetSockets = sockets.filter(
      (s) => s.data.organizer?.organizerId === organizerId,
    );
    if (targetSockets.length === 0) return;

    const session = await resolveSocketOrganizerSession(organizerId, userId);
    const nextRooms = new Set(
      session
        ? getOrganizerRoomsForSession(
            organizerId,
            session.isOwner,
            session.permissions,
          )
        : [],
    );

    for (const socket of targetSockets) {
      socket.data.organizer = session;

      for (const room of socket.rooms) {
        if (isOrganizerRoom(room, organizerId) && !nextRooms.has(room)) {
          socket.leave(room);
        }
      }

      for (const room of nextRooms) {
        if (!socket.rooms.has(room)) {
          socket.join(room);
        }
      }
    }
  } catch (err) {
    socketLogger.error(
      { err, organizerId, userId },
      "syncOrganizerSocketRooms failed",
    );
  }
}

/**
 * Re-synchronizes active sockets for every member assigned a specific organizer role.
 */
export async function syncOrganizerRoleSocketRooms(
  organizerId: number,
  roleId: number,
): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    const assignments = await prisma.organizerMemberRole.findMany({
      where: {
        organizerRoleId: roleId,
        organizerMember: { organizerId },
      },
      select: {
        organizerMember: { select: { userId: true } },
      },
    });
    const uniqueUserIds = [
      ...new Set(assignments.map((a) => a.organizerMember.userId)),
    ];
    await Promise.all(
      uniqueUserIds.map((userId) =>
        syncOrganizerSocketRooms(organizerId, userId),
      ),
    );
  } catch (err) {
    socketLogger.error(
      { err, organizerId, roleId },
      "syncOrganizerRoleSocketRooms failed",
    );
  }
}

/**
 * Re-synchronizes all active sockets of a user for platform ops rooms (`ops:*`).
 */
export async function syncPlatformAdminSocketRooms(
  userId: number,
): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    const sockets = await server.in(userRoom(userId)).fetchSockets();
    if (sockets.length === 0) return;

    const session = await resolveSocketPlatformSession(userId);
    const nextRooms = new Set(
      session
        ? getPlatformRoomsForSession(session.isSuperAdmin, session.permissions)
        : [],
    );

    for (const socket of sockets) {
      socket.data.platformAdmin = session;

      for (const room of socket.rooms) {
        if (isPlatformRoom(room) && !nextRooms.has(room)) {
          socket.leave(room);
        }
      }

      for (const room of nextRooms) {
        if (!socket.rooms.has(room)) {
          socket.join(room);
        }
      }
    }
  } catch (err) {
    socketLogger.error({ err, userId }, "syncPlatformAdminSocketRooms failed");
  }
}

/**
 * Evicts all sockets currently subscribed to an organizer's rooms (e.g. on suspension).
 */
export async function evictOrganizerSockets(organizerId: number): Promise<void> {
  const server = getIO();
  if (!server) return;

  try {
    const sockets = await server.fetchSockets();
    const targetSockets = sockets.filter(
      (s) => s.data.organizer?.organizerId === organizerId,
    );
    await Promise.all(
      targetSockets.map(async (socket) => {
        socket.data.organizer = null;
        for (const room of socket.rooms) {
          if (isOrganizerRoom(room, organizerId)) {
            await socket.leave(room);
          }
        }
      }),
    );
  } catch (err) {
    socketLogger.error({ err, organizerId }, "evictOrganizerSockets failed");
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
