import type { Permission } from "../shared/permissions.ts";
import { getIO } from "./socket.server.ts";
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
    console.error("[socket] emitUserNotification failed:", err);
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
    console.error("[socket] emitAdminNotification failed:", err);
  }
}
