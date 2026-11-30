import type { LeagueStatus } from "../../../../prisma/generated/prisma/enums.ts";
import { todayInTehran } from "../../../../utils/date.util.ts";

export const LEAGUE_STATUS_VALUES = [
  "INACTIVE",
  "REGISTRATION",
  "ACTIVE",
  "FINISHED",
] as const;

export type LeagueStatusValue = (typeof LEAGUE_STATUS_VALUES)[number];

export function isLeagueFinished(status: LeagueStatus): boolean {
  return status === "FINISHED";
}

/** League statuses in which a team's roster members are locked. */
export const ROSTER_LOCKING_LEAGUE_STATUSES = ["ACTIVE", "FINISHED"] as const;

/** League statuses in which a team cannot be deleted (policy owned by leagues). */
export const LEAGUE_STATUSES_BLOCKING_TEAM_DELETE = [
  "REGISTRATION",
  "ACTIVE",
] as const;

export function isRosterWindowOpen(
  rosterDeadline: Date | null,
  now: Date = new Date(),
): boolean {
  if (!rosterDeadline) return true;
  const deadlineDay = rosterDeadline.toISOString().slice(0, 10);
  return todayInTehran(now) <= deadlineDay;
}

export function canEditByStatus(
  status: LeagueStatus,
  isAdmin: boolean,
): boolean {
  if (isAdmin) return status === "REGISTRATION" || status === "ACTIVE";
  return status === "REGISTRATION";
}

export type AgeIneligibilityReason = "BIRTH_DATE_MISSING" | "TOO_OLD";

/** Every reason a candidate can be ineligible, including the league-wide rule. */
export type IneligibilityReason = AgeIneligibilityReason | "IN_OTHER_TEAM";

export function isPlayerAgeEligible(
  birthDate: Date | null,
  minBirthDate: Date,
): { ok: true } | { ok: false; reason: AgeIneligibilityReason } {
  if (!birthDate) return { ok: false, reason: "BIRTH_DATE_MISSING" };
  if (birthDate.getTime() < minBirthDate.getTime())
    return { ok: false, reason: "TOO_OLD" };
  return { ok: true };
}


