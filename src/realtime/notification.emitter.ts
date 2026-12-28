import type { Permission } from "../shared/permissions/legacy.permissions.ts";
import type { OrganizerPermission } from "../shared/permissions/organizer.permissions.ts";
import type { PlatformPermission } from "../shared/permissions/platform.permissions.ts";
import { createModuleLogger } from "../logger/logger.ts";
import { getIO } from "./socket.server.ts";
import {
  ADMIN_ALL_ROOM,
  adminPermRoom,
  organizerOwnerRoom,
  organizerPermRoom,
  PLATFORM_ALL_ROOM,
  platformPermRoom,
  userRoom,
} from "./realtime.rooms.ts";
import type { NotificationPayload } from "./realtime.types.ts";

const socketLogger = createModuleLogger("socket");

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

export function emitOrganizerNotification(
  organizerId: number,
  requiredPermission: OrganizerPermission,
  payload: NotificationPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server
      .to([
        organizerOwnerRoom(organizerId),
        organizerPermRoom(organizerId, requiredPermission),
      ])
      .emit("notification:new", payload);
  } catch (err) {
    socketLogger.error(
      { err, organizerId, requiredPermission },
      "emitOrganizerNotification failed",
    );
  }
}

export function emitPlatformAdminNotification(
  requiredPermission: PlatformPermission,
  payload: NotificationPayload,
): void {
  const server = getIO();
  if (!server) return;

  try {
    server
      .to([PLATFORM_ALL_ROOM, platformPermRoom(requiredPermission)])
      .emit("notification:new", payload);
  } catch (err) {
    socketLogger.error(
      { err, requiredPermission },
      "emitPlatformAdminNotification failed",
    );
  }
}
