import {
  expandOrganizerPermissions,
  type OrganizerPermission,
} from "../../../shared/permissions/organizer.permissions.ts";

export const MAX_ROLES_PER_ORGANIZER = 50;

/**
 * Prevents privilege escalation: a non-owner member with role/member management
 * permissions may never grant, edit, or manage permissions that they do not
 * themselves hold. Owners bypass this check unconditionally.
 */
export function hasPrivilegeEscalation(
  actor: { isOwner: boolean; permissions: readonly OrganizerPermission[] },
  targetPermissions: readonly string[],
): boolean {
  if (actor.isOwner) return false;
  const actorPermSet = new Set<string>(
    expandOrganizerPermissions(actor.permissions),
  );
  const expandedTarget = expandOrganizerPermissions(targetPermissions);
  return expandedTarget.some((perm) => !actorPermSet.has(perm));
}
