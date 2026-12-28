import { expandPermissions, type Permission } from "../shared/permissions/legacy.permissions.ts";
import {
  expandOrganizerPermissions,
  type OrganizerPermission,
} from "../shared/permissions/organizer.permissions.ts";
import {
  expandPlatformPermissions,
  type PlatformPermission,
} from "../shared/permissions/platform.permissions.ts";
import type { AdminLevel } from "../prisma/generated/prisma/enums.ts";

export const LIVE_GAMES_ROOM = "live-games";
export const ADMIN_ALL_ROOM = "admin:all";
export const PLATFORM_ALL_ROOM = "ops:all";

export function gameRoom(gameId: number): string {
  return `game:${gameId}`;
}

export function userRoom(userId: number): string {
  return `user:${userId}`;
}

export function adminPermRoom(permission: Permission): string {
  return `admin:perm:${permission}`;
}

export function getAdminRoomsForSession(
  adminLevel: AdminLevel | null,
  rawPermissions: readonly string[],
): string[] {
  if (!adminLevel) return [];
  if (adminLevel === "SUPER_ADMIN") return [ADMIN_ALL_ROOM];

  const expanded = expandPermissions(rawPermissions);
  return expanded
    .filter((code) => code.endsWith(".view"))
    .map((code) => adminPermRoom(code));
}

export function organizerOwnerRoom(organizerId: number): string {
  return `organizer:${organizerId}:owner`;
}

export function organizerPermRoom(
  organizerId: number,
  permission: OrganizerPermission,
): string {
  return `organizer:${organizerId}:perm:${permission}`;
}

export function isOrganizerRoom(room: string, organizerId?: number): boolean {
  if (organizerId !== undefined) {
    return room.startsWith(`organizer:${organizerId}:`);
  }
  return room.startsWith("organizer:");
}

export function getOrganizerRoomsForSession(
  organizerId: number,
  isOwner: boolean,
  rawPermissions: readonly string[],
): string[] {
  if (isOwner) {
    return [organizerOwnerRoom(organizerId)];
  }
  return expandOrganizerPermissions(rawPermissions).map((code) =>
    organizerPermRoom(organizerId, code),
  );
}

export function platformPermRoom(permission: PlatformPermission): string {
  return `ops:perm:${permission}`;
}

export function isPlatformRoom(room: string): boolean {
  return room === PLATFORM_ALL_ROOM || room.startsWith("ops:perm:");
}

export function getPlatformRoomsForSession(
  isSuperAdmin: boolean,
  rawPermissions: readonly string[],
): string[] {
  if (isSuperAdmin) {
    return [PLATFORM_ALL_ROOM];
  }
  return expandPlatformPermissions(rawPermissions).map((code) =>
    platformPermRoom(code),
  );
}
