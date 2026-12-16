import { isSeasonEditable } from "../../../seasons/lib/season.rules.ts";

export const MEMBERSHIP_REQUEST_TTL_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function buildPendingKey(
  kind: "TEAM_INVITE",
  teamId: number,
  seasonId: number,
  targetUserId: number,
  role: "COACH" | "PLAYER",
): string {
  return `${kind}:${teamId}:${seasonId}:${targetUserId}:${role}`;
}

export function computeExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + MEMBERSHIP_REQUEST_TTL_DAYS * MS_PER_DAY);
}

export function isRequestExpired(
  req: { status: string; expiresAt: Date | null },
  season: { isActive: boolean; endDate: Date },
  now: Date = new Date(),
): boolean {
  if (req.status === "EXPIRED") return true;
  if (req.status !== "PENDING") return false;
  if (req.expiresAt !== null && req.expiresAt.getTime() <= now.getTime()) {
    return true;
  }
  return !isSeasonEditable(season, now);
}

export function remainingDays(
  expiresAt: Date | null,
  now: Date = new Date(),
): number | null {
  if (!expiresAt) return null;
  const diffMs = expiresAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / MS_PER_DAY);
}
