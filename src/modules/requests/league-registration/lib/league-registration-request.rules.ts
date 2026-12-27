import {
  isEditionFull,
  isRosterWindowOpen,
} from "../../../leagues/editions/lib/league-edition.rules.ts";
import { isPlayerAgeEligible } from "../../../../shared/age-eligibility.ts";
import type {
  LeagueRegistrationDirection,
  LeagueRegistrationRequestStatus,
  LeagueStatus,
  OrganizationStatus,
  TeamStatus,
} from "../../../../prisma/generated/prisma/enums.ts";

export const LEAGUE_REGISTRATION_DIRECTION_VALUES = [
  "CLUB_REQUEST",
  "ORGANIZER_INVITE",
] as const;

export type LeagueRegistrationDirectionValue =
  (typeof LEAGUE_REGISTRATION_DIRECTION_VALUES)[number];

export const LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
] as const;

export type LeagueRegistrationRequestStatusValue =
  (typeof LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES)[number];

export function buildLeagueRegistrationPendingKey(
  leagueEditionId: number,
  teamId: number,
): string {
  return `EDITION_REG:${leagueEditionId}:${teamId}`;
}

export type ApproveLockCode =
  | "NOT_PENDING"
  | "EDITION_STATUS_CLOSED"
  | "WINDOW_CLOSED"
  | "CAPACITY_FULL"
  | "TEAM_NOT_ACTIVE"
  | "ORG_NOT_ACTIVE"
  | "NO_SEASON_ROSTER"
  | "ALREADY_REGISTERED";

export type RejectLockCode = "NOT_PENDING";

export type CancelLockCode = "NOT_PENDING" | "WRONG_DIRECTION";

export type RegistrationIssueCode =
  | "AGE_CATEGORY_MISMATCH"
  | "NO_ELIGIBLE_PLAYERS";

export function evaluateApproveRequest(facts: {
  requestStatus: LeagueRegistrationRequestStatus;
  editionStatus: LeagueStatus;
  rosterDeadline?: Date | null;
  now?: Date;
  activeTeamsCount: number;
  maxTeams: number | null;
  teamStatus: TeamStatus;
  organizationStatus: OrganizationStatus;
  seasonRosterCount: number;
  alreadyActiveInEdition: boolean;
}): ApproveLockCode | null {
  if (facts.requestStatus !== "PENDING") return "NOT_PENDING";
  if (facts.editionStatus !== "REGISTRATION") return "EDITION_STATUS_CLOSED";
  if (
    facts.rosterDeadline !== undefined &&
    !isRosterWindowOpen(facts.rosterDeadline, facts.now)
  ) {
    return "WINDOW_CLOSED";
  }
  if (facts.teamStatus !== "ACTIVE") return "TEAM_NOT_ACTIVE";
  if (facts.organizationStatus !== "ACTIVE") return "ORG_NOT_ACTIVE";
  if (facts.alreadyActiveInEdition) return "ALREADY_REGISTERED";
  if (facts.seasonRosterCount <= 0) return "NO_SEASON_ROSTER";
  if (isEditionFull(facts.activeTeamsCount, facts.maxTeams)) {
    return "CAPACITY_FULL";
  }
  return null;
}

export function evaluateRejectRequest(
  requestStatus: LeagueRegistrationRequestStatus,
): RejectLockCode | null {
  return requestStatus === "PENDING" ? null : "NOT_PENDING";
}

export function evaluateAdminCancelInvite(
  requestStatus: LeagueRegistrationRequestStatus,
  direction: LeagueRegistrationDirection,
): CancelLockCode | null {
  if (direction !== "ORGANIZER_INVITE") return "WRONG_DIRECTION";
  if (requestStatus !== "PENDING") return "NOT_PENDING";
  return null;
}

export interface RegistrationIssueDescriptor {
  code: RegistrationIssueCode;
  params: Record<string, string | number | boolean | null>;
}

export function evaluateRegistrationIssues(input: {
  teamAgeCategoryId: number | null;
  teamAgeCategoryName: string | null;
  editionAgeCategoryId: number;
  editionAgeCategoryName: string;
  eligiblePlayersCount: number;
}): RegistrationIssueDescriptor[] {
  const issues: RegistrationIssueDescriptor[] = [];
  if (
    input.teamAgeCategoryId !== null &&
    input.teamAgeCategoryId !== input.editionAgeCategoryId
  ) {
    issues.push({
      code: "AGE_CATEGORY_MISMATCH",
      params: {
        teamCategory: input.teamAgeCategoryName ?? "نامشخص",
        editionCategory: input.editionAgeCategoryName,
      },
    });
  }
  if (input.eligiblePlayersCount === 0) {
    issues.push({
      code: "NO_ELIGIBLE_PLAYERS",
      params: {},
    });
  }
  return issues;
}

export function countEligiblePlayersForCutoff(
  playerBirthDates: readonly (Date | null)[],
  minBirthDate: Date | null,
): number {
  let count = 0;
  for (const birthDate of playerBirthDates) {
    if (isPlayerAgeEligible(birthDate, minBirthDate).ok) count += 1;
  }
  return count;
}
