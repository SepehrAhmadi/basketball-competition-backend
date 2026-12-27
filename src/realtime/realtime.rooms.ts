import { expandPermissions, type Permission } from "../shared/permissions/legacy.permissions.ts";
import type { AdminLevel } from "../prisma/generated/prisma/enums.ts";

export const LIVE_GAMES_ROOM = "live-games";
export const ADMIN_ALL_ROOM = "admin:all";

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
