export const ORGANIZER_INVITE_TTL_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function buildOrganizerInvitePendingKey(
  organizerId: number,
  targetUserId: number,
): string {
  return `ORGANIZER_INVITE:${organizerId}:${targetUserId}`;
}

export function computeOrganizerInviteExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + ORGANIZER_INVITE_TTL_DAYS * MS_PER_DAY);
}

export function isOrganizerInviteExpired(
  invite: { status: string; expiresAt: Date | null },
  now: Date = new Date(),
): boolean {
  if (invite.status === "EXPIRED") return true;
  if (invite.status !== "PENDING") return false;
  return invite.expiresAt !== null && invite.expiresAt.getTime() <= now.getTime();
}

export function remainingOrganizerInviteDays(
  expiresAt: Date | null,
  now: Date = new Date(),
): number | null {
  if (!expiresAt) return null;
  const diffMs = expiresAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / MS_PER_DAY);
}
