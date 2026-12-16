import type {
  LeagueRegistrationMode,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import { todayInTehran } from "../../../../utils/date.util.ts";
import {
  isPlayerAgeEligible,
  type AgeIneligibilityReason,
} from "../../../../shared/age-eligibility.ts";

export { isPlayerAgeEligible, type AgeIneligibilityReason };

export const LEAGUE_STATUS_VALUES = [
  "INACTIVE",
  "REGISTRATION",
  "ACTIVE",
  "FINISHED",
] as const;

export type LeagueStatusValue = (typeof LEAGUE_STATUS_VALUES)[number];

export const LEAGUE_REGISTRATION_MODE_VALUES = [
  "OPEN",
  "APPROVAL_REQUIRED",
] as const;

export type LeagueRegistrationModeValue =
  (typeof LEAGUE_REGISTRATION_MODE_VALUES)[number];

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

export function effectiveMinPlayersPerTeam(
  minPlayersPerTeam: number | null | undefined,
): number {
  return minPlayersPerTeam ?? 1;
}

export function isEditionFull(
  activeTeams: number,
  maxTeams: number | null | undefined,
): boolean {
  if (maxTeams === null || maxTeams === undefined) return false;
  return activeTeams >= maxTeams;
}

export function remainingEditionSlots(
  activeTeams: number,
  maxTeams: number | null | undefined,
): number | null {
  if (maxTeams === null || maxTeams === undefined) return null;
  return Math.max(0, maxTeams - activeTeams);
}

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

/** Every reason a candidate can be ineligible, including the league-wide rule. */
export type IneligibilityReason = AgeIneligibilityReason | "IN_OTHER_TEAM";

export type ActiveRequirementReason = "MIN_TEAMS" | "TEAM_WITHOUT_PLAYERS";

export type ActiveRequirementResult =
  | { ok: true }
  | { ok: false; reason: ActiveRequirementReason; minPlayers: number };

export function evaluateActiveRequirements(
  playerCountsPerTeam: number[],
  minPlayersPerTeam?: number | null,
): ActiveRequirementResult {
  const minPlayers = effectiveMinPlayersPerTeam(minPlayersPerTeam);
  if (playerCountsPerTeam.length < 2) {
    return { ok: false, reason: "MIN_TEAMS", minPlayers };
  }
  if (playerCountsPerTeam.some((count) => count < minPlayers)) {
    return { ok: false, reason: "TEAM_WITHOUT_PLAYERS", minPlayers };
  }
  return { ok: true };
}

export type EditionDecision<R extends string> =
  | { allowed: true }
  | { allowed: false; reason: R };

export type EditionDeleteDenial =
  | "STATUS_NOT_DELETABLE"
  | "HAS_TEAMS"
  | "HAS_GAMES"
  | "HAS_BRACKET"
  | "HAS_PENDING_REQUESTS";

export type EditionStatusDenial =
  | "HAS_GAMES"
  | "HAS_BRACKET"
  | "DEADLINE_REQUIRED"
  | ActiveRequirementReason;

export function evaluateEditionDelete(input: {
  status: LeagueStatusValue;
  activeTeams: number;
  gameCount: number;
  hasBracket?: boolean;
  pendingRequestsCount?: number;
}): EditionDecision<EditionDeleteDenial> {
  if (input.status !== "INACTIVE" && input.status !== "REGISTRATION")
    return { allowed: false, reason: "STATUS_NOT_DELETABLE" };
  if (input.activeTeams > 0) return { allowed: false, reason: "HAS_TEAMS" };
  if (input.gameCount > 0) return { allowed: false, reason: "HAS_GAMES" };
  if (input.hasBracket) return { allowed: false, reason: "HAS_BRACKET" };
  if ((input.pendingRequestsCount ?? 0) > 0)
    return { allowed: false, reason: "HAS_PENDING_REQUESTS" };
  return { allowed: true };
}

export function evaluateEditionStatusChange(input: {
  from: LeagueStatusValue;
  to: LeagueStatusValue;
  gameCount: number;
  hasBracket?: boolean;
  rosterDeadline: Date | null;
  activeRequirement: ActiveRequirementResult;
  now?: Date;
}): EditionDecision<EditionStatusDenial> {
  if (input.from === input.to) return { allowed: true };

  if (
    (input.to === "INACTIVE" || input.to === "REGISTRATION") &&
    input.gameCount > 0
  )
    return { allowed: false, reason: "HAS_GAMES" };

  if (
    (input.to === "INACTIVE" || input.to === "REGISTRATION") &&
    input.hasBracket
  )
    return { allowed: false, reason: "HAS_BRACKET" };

  // Note: isRosterWindowOpen(null) returns true, so the null check is required.
  if (
    input.to === "REGISTRATION" &&
    !(input.rosterDeadline !== null && isRosterWindowOpen(input.rosterDeadline, input.now))
  )
    return { allowed: false, reason: "DEADLINE_REQUIRED" };

  if (input.to === "ACTIVE" && !input.activeRequirement.ok)
    return { allowed: false, reason: input.activeRequirement.reason };

  return { allowed: true };
}

export function evaluateRegistrationModeChange(input: {
  currentMode: LeagueRegistrationMode;
  nextMode: LeagueRegistrationMode;
  pendingRequestsCount: number;
}): EditionDecision<"HAS_PENDING_REQUESTS"> {
  if (input.currentMode !== input.nextMode && input.pendingRequestsCount > 0) {
    return { allowed: false, reason: "HAS_PENDING_REQUESTS" };
  }
  return { allowed: true };
}

export type EditionCapacityDenial =
  | "MAX_TEAMS_BELOW_CURRENT"
  | "MAX_PLAYERS_BELOW_MIN"
  | "MAX_PLAYERS_BELOW_CURRENT";

export function evaluateEditionCapacityLimits(input: {
  maxTeams: number | null;
  activeTeams: number;
  minPlayersPerTeam: number | null;
  maxPlayersPerTeam: number | null;
  maxCurrentTeamPlayers: number;
}): EditionDecision<EditionCapacityDenial> {
  if (input.maxTeams !== null && input.maxTeams < input.activeTeams) {
    return { allowed: false, reason: "MAX_TEAMS_BELOW_CURRENT" };
  }
  const effectiveMin = effectiveMinPlayersPerTeam(input.minPlayersPerTeam);
  if (
    input.maxPlayersPerTeam !== null &&
    input.maxPlayersPerTeam < effectiveMin
  ) {
    return { allowed: false, reason: "MAX_PLAYERS_BELOW_MIN" };
  }
  if (
    input.maxPlayersPerTeam !== null &&
    input.maxPlayersPerTeam < input.maxCurrentTeamPlayers
  ) {
    return { allowed: false, reason: "MAX_PLAYERS_BELOW_CURRENT" };
  }
  return { allowed: true };
}

export function evaluateRosterPlayerLimit(input: {
  currentPlayers: number;
  addingPlayers: number;
  maxPlayersPerTeam: number | null | undefined;
}): EditionDecision<"ROSTER_CAPACITY_FULL"> {
  if (input.maxPlayersPerTeam === null || input.maxPlayersPerTeam === undefined) {
    return { allowed: true };
  }
  if (input.currentPlayers + input.addingPlayers > input.maxPlayersPerTeam) {
    return { allowed: false, reason: "ROSTER_CAPACITY_FULL" };
  }
  return { allowed: true };
}


