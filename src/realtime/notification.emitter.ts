import type { Permission } from "../shared/permissions/legacy.permissions.ts";
import { createModuleLogger } from "../logger/logger.ts";
import { getIO } from "./socket.server.ts";

const socketLogger = createModuleLogger("socket");
import {
  ADMIN_ALL_ROOM,
  adminPermRoom,
  userRoom,
} from "./realtime.rooms.ts";
import type { NotificationPayload } from "./realtime.types.ts";

export function emitUserNotification(
  userId: number,
  payload: NotificationPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server.to(userRoom(userId)).emit("notification:new", payload);
  } catch (err) {
    socketLogger.error({ err, userId }, "emitUserNotification failed");
  }
}

export function emitAdminNotification(
  requiredPermission: Permission,
  payload: NotificationPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server
      .to([ADMIN_ALL_ROOM, adminPermRoom(requiredPermission)])
      .emit("notification:new", payload);
  } catch (err) {
    socketLogger.error(
      { err, requiredPermission },
      "emitAdminNotification failed",
    );
  }
}
