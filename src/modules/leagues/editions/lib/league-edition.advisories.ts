import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type { Denial, LockReason } from "../league-editions.policy.ts";
import {
  LEAGUE_STATUS_VALUES,
  effectiveMinPlayersPerTeam,
  evaluateActiveRequirements,
  evaluateEditionDelete,
  evaluateEditionStatusChange,
  type EditionDeleteDenial,
  type EditionStatusDenial,
  type IneligibilityReason,
  type LeagueStatusValue,
} from "./league-edition.rules.ts";

export type ToggleLockCode = Exclude<LockReason, null>;

export function buildDenialLock(reason: Denial | null): Advisory<Denial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", messages.advisory.leagueDenial[reason]);
}

/**
 * Why a roster row cannot be toggled by this actor. `null` means "no reason"
 * and is a normal answer: view-only roles get `canToggle: false` with no lock
 * because the restriction is the role itself, not one specific row rule.
 */
export function buildToggleLock(
  reason: LockReason,
): Advisory<ToggleLockCode> | null {
  if (reason === null) return null;
  const message =
    reason === "OWN_ROW"
      ? messages.advisory.leagueRoster.ownRow
      : messages.advisory.leagueRoster.managerOnly;
  return makeAdvisory(reason, "BLOCKER", message);
}

export function buildRosterCapacityLock(
  isFull: boolean,
): Advisory<"ROSTER_CAPACITY_FULL"> | null {
  if (!isFull) return null;
  return makeAdvisory(
    "ROSTER_CAPACITY_FULL",
    "BLOCKER",
    messages.advisory.leagueRoster.rosterCapacityFull,
  );
}

export function buildTeamRosterIssues(
  playersCount: number,
  minPlayersPerTeam: number | null | undefined,
): Advisory<"ROSTER_INCOMPLETE">[] {
  const min = effectiveMinPlayersPerTeam(minPlayersPerTeam);
  if (playersCount >= min) return [];
  return [
    makeAdvisory(
      "ROSTER_INCOMPLETE",
      "WARNING",
      messages.advisory.leagueRoster.rosterIncomplete,
      { current: playersCount, min },
    ),
  ];
}

export interface EditionLockFacts {
  activeTeams: number;
  gameCount: number;
  hasBracket: boolean;
  playerCountsPerTeam: number[];
  maxPlayersInAnyTeam: number;
  pendingRequestsCount: number;
  pendingInvitesCount: number;
}

export function emptyEditionLockFacts(): EditionLockFacts {
  return {
    activeTeams: 0,
    gameCount: 0,
    hasBracket: false,
    playerCountsPerTeam: [],
    maxPlayersInAnyTeam: 0,
    pendingRequestsCount: 0,
    pendingInvitesCount: 0,
  };
}

export type EditionLockCode = EditionDeleteDenial | EditionStatusDenial;
export type RegistrationModeLockCode = "HAS_PENDING_REQUESTS";

export interface EditionStatusOption {
  status: LeagueStatusValue;
  lock: Advisory<EditionLockCode> | null;
}

export interface EditionLocks {
  deleteLock: Advisory<EditionLockCode> | null;
  registrationModeLock: Advisory<RegistrationModeLockCode> | null;
  statusOptions: EditionStatusOption[];
}

export interface BuildEditionLocksInput {
  status: LeagueStatusValue;
  rosterDeadline: Date | null;
  minPlayersPerTeam?: number | null;
  facts: EditionLockFacts;
  now?: Date;
}

type LockKind = "delete" | "status";

const LOCK_MESSAGES: Record<LockKind, Record<string, string>> = {
  delete: {
    STATUS_NOT_DELETABLE: messages.advisory.leagueEdition.deleteStatus,
    HAS_TEAMS: messages.advisory.leagueEdition.hasTeams,
    HAS_GAMES: messages.advisory.leagueEdition.hasGames,
    HAS_BRACKET: messages.advisory.leagueEdition.hasBracket,
    HAS_PENDING_REQUESTS: messages.advisory.leagueEdition.hasPendingRequests,
  },
  status: {
    HAS_GAMES: messages.advisory.leagueEdition.hasGames,
    HAS_BRACKET: messages.advisory.leagueEdition.hasBracket,
    DEADLINE_REQUIRED: messages.advisory.leagueEdition.deadlineRequired,
    MIN_TEAMS: messages.advisory.leagueEdition.minTeams,
    TEAM_WITHOUT_PLAYERS: messages.advisory.leagueEdition.teamWithoutPlayers,
  },
};

function lock(
  kind: LockKind,
  code: EditionLockCode,
  params?: Record<string, string | number | boolean | null>,
): Advisory<EditionLockCode> {
  return makeAdvisory(code, "BLOCKER", LOCK_MESSAGES[kind][code], params);
}

export function buildEditionLocks(input: BuildEditionLocksInput): EditionLocks {
  const activeRequirement = evaluateActiveRequirements(
    input.facts.playerCountsPerTeam,
    input.minPlayersPerTeam,
  );
  const totalPending =
    input.facts.pendingRequestsCount + input.facts.pendingInvitesCount;
  const del = evaluateEditionDelete({
    status: input.status,
    activeTeams: input.facts.activeTeams,
    gameCount: input.facts.gameCount,
    hasBracket: input.facts.hasBracket,
    pendingRequestsCount: totalPending,
  });

  const registrationModeLock: Advisory<RegistrationModeLockCode> | null =
    input.facts.pendingRequestsCount > 0
      ? makeAdvisory(
          "HAS_PENDING_REQUESTS",
          "BLOCKER",
          messages.advisory.leagueEdition.hasPendingRequests,
          { count: input.facts.pendingRequestsCount },
        )
      : null;

  return {
    deleteLock: del.allowed
      ? null
      : lock(
          "delete",
          del.reason,
          del.reason === "HAS_PENDING_REQUESTS"
            ? { count: totalPending }
            : undefined,
        ),
    registrationModeLock,
    statusOptions: LEAGUE_STATUS_VALUES.map((to) => {
      const decision = evaluateEditionStatusChange({
        from: input.status,
        to,
        gameCount: input.facts.gameCount,
        hasBracket: input.facts.hasBracket,
        rosterDeadline: input.rosterDeadline,
        activeRequirement,
        now: input.now,
      });
      return {
        status: to,
        lock: decision.allowed
          ? null
          : lock(
              "status",
              decision.reason,
              decision.reason === "TEAM_WITHOUT_PLAYERS"
                ? { minPlayers: activeRequirement.ok ? 1 : activeRequirement.minPlayers }
                : undefined,
            ),
      };
    }),
  };
}

const INELIGIBILITY_MESSAGES: Record<IneligibilityReason, string> = {
  BIRTH_DATE_MISSING: messages.advisory.leagueRoster.birthDateMissing,
  TOO_OLD: messages.advisory.leagueRoster.tooOld,
  IN_OTHER_TEAM: messages.advisory.leagueRoster.inOtherTeam,
};

/** Why a player cannot be added to this league's roster. */
export function buildIneligibility(
  reason: IneligibilityReason | null,
): Advisory<IneligibilityReason> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", INELIGIBILITY_MESSAGES[reason]);
}
