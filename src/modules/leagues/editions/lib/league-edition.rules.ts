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

export type ActiveRequirementReason = "MIN_TEAMS" | "TEAM_WITHOUT_PLAYERS";

export type ActiveRequirementResult =
  | { ok: true }
  | { ok: false; reason: ActiveRequirementReason };

export function evaluateActiveRequirements(
  playerCountsPerTeam: number[],
): ActiveRequirementResult {
  if (playerCountsPerTeam.length < 2) return { ok: false, reason: "MIN_TEAMS" };
  if (playerCountsPerTeam.some((count) => count === 0))
    return { ok: false, reason: "TEAM_WITHOUT_PLAYERS" };
  return { ok: true };
}

export type EditionDecision<R extends string> =
  | { allowed: true }
  | { allowed: false; reason: R };

export type EditionDeleteDenial =
  | "STATUS_NOT_DELETABLE"
  | "HAS_TEAMS"
  | "HAS_GAMES";

export type EditionEditDenial = "FINISHED_LOCKED";

export type EditionStatusDenial =
  | "FINISHED_LOCKED"
  | "HAS_GAMES"
  | "DEADLINE_REQUIRED"
  | ActiveRequirementReason;

export function evaluateEditionDelete(input: {
  status: LeagueStatusValue;
  activeTeams: number;
  gameCount: number;
}): EditionDecision<EditionDeleteDenial> {
  if (input.status !== "INACTIVE" && input.status !== "REGISTRATION")
    return { allowed: false, reason: "STATUS_NOT_DELETABLE" };
  if (input.activeTeams > 0) return { allowed: false, reason: "HAS_TEAMS" };
  if (input.gameCount > 0) return { allowed: false, reason: "HAS_GAMES" };
  return { allowed: true };
}

export function evaluateEditionEdit(input: {
  status: LeagueStatusValue;
}): EditionDecision<EditionEditDenial> {
  if (input.status === "FINISHED")
    return { allowed: false, reason: "FINISHED_LOCKED" };
  return { allowed: true };
}

export function evaluateEditionStatusGate(input: {
  from: LeagueStatusValue;
  isSuperAdmin: boolean;
}): EditionDecision<"FINISHED_LOCKED"> {
  if (input.from === "FINISHED" && !input.isSuperAdmin)
    return { allowed: false, reason: "FINISHED_LOCKED" };
  return { allowed: true };
}

export function evaluateEditionStatusChange(input: {
  from: LeagueStatusValue;
  to: LeagueStatusValue;
  isSuperAdmin: boolean;
  gameCount: number;
  rosterDeadline: Date | null;
  activeRequirement: ActiveRequirementResult;
  now?: Date;
}): EditionDecision<EditionStatusDenial> {
  if (input.from === input.to) return { allowed: true };

  const gate = evaluateEditionStatusGate(input);
  if (!gate.allowed) return gate;

  if (
    (input.to === "INACTIVE" || input.to === "REGISTRATION") &&
    input.gameCount > 0
  )
    return { allowed: false, reason: "HAS_GAMES" };

  if (
    input.to === "REGISTRATION" &&
    !(input.rosterDeadline !== null && isRosterWindowOpen(input.rosterDeadline, input.now))
  )
    return { allowed: false, reason: "DEADLINE_REQUIRED" };

  if (input.to === "ACTIVE" && !input.activeRequirement.ok)
    return { allowed: false, reason: input.activeRequirement.reason };

  return { allowed: true };
}


