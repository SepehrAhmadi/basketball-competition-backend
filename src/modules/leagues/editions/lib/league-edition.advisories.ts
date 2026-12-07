import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type { Denial, LockReason } from "../league-editions.policy.ts";
import {
  LEAGUE_STATUS_VALUES,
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

export interface EditionLockFacts {
  activeTeams: number;
  gameCount: number;
  hasBracket: boolean;
  playerCountsPerTeam: number[];
}

export function emptyEditionLockFacts(): EditionLockFacts {
  return { activeTeams: 0, gameCount: 0, hasBracket: false, playerCountsPerTeam: [] };
}

export type EditionLockCode = EditionDeleteDenial | EditionStatusDenial;

export interface EditionStatusOption {
  status: LeagueStatusValue;
  lock: Advisory<EditionLockCode> | null;
}

export interface EditionLocks {
  deleteLock: Advisory<EditionLockCode> | null;
  statusOptions: EditionStatusOption[];
}

export interface BuildEditionLocksInput {
  status: LeagueStatusValue;
  rosterDeadline: Date | null;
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
  },
  status: {
    HAS_GAMES: messages.advisory.leagueEdition.hasGames,
    HAS_BRACKET: messages.advisory.leagueEdition.hasBracket,
    DEADLINE_REQUIRED: messages.advisory.leagueEdition.deadlineRequired,
    MIN_TEAMS: messages.advisory.leagueEdition.minTeams,
    TEAM_WITHOUT_PLAYERS: messages.advisory.leagueEdition.teamWithoutPlayers,
  },
};

function lock(kind: LockKind, code: EditionLockCode): Advisory<EditionLockCode> {
  return makeAdvisory(code, "BLOCKER", LOCK_MESSAGES[kind][code]);
}

export function buildEditionLocks(input: BuildEditionLocksInput): EditionLocks {
  const activeRequirement = evaluateActiveRequirements(
    input.facts.playerCountsPerTeam,
  );
  const del = evaluateEditionDelete({
    status: input.status,
    activeTeams: input.facts.activeTeams,
    gameCount: input.facts.gameCount,
    hasBracket: input.facts.hasBracket,
  });

  return {
    deleteLock: del.allowed ? null : lock("delete", del.reason),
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
        lock: decision.allowed ? null : lock("status", decision.reason),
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
