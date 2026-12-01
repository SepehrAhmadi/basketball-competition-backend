import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import {
  LEAGUE_STATUS_VALUES,
  evaluateActiveRequirements,
  evaluateEditionDelete,
  evaluateEditionEdit,
  evaluateEditionStatusChange,
  evaluateEditionStatusGate,
  type EditionDeleteDenial,
  type EditionEditDenial,
  type EditionStatusDenial,
  type LeagueStatusValue,
} from "./league-edition.rules.ts";

export interface EditionLockFacts {
  activeTeams: number;
  gameCount: number;
  playerCountsPerTeam: number[];
}

export function emptyEditionLockFacts(): EditionLockFacts {
  return { activeTeams: 0, gameCount: 0, playerCountsPerTeam: [] };
}

export type EditionLockCode =
  | EditionDeleteDenial
  | EditionEditDenial
  | EditionStatusDenial;

export interface EditionStatusOption {
  status: LeagueStatusValue;
  lock: Advisory<EditionLockCode> | null;
}

export interface EditionLocks {
  deleteLock: Advisory<EditionLockCode> | null;
  editLock: Advisory<EditionLockCode> | null;
  statusLock: Advisory<EditionLockCode> | null;
  statusOptions: EditionStatusOption[];
}

export interface BuildEditionLocksInput {
  status: LeagueStatusValue;
  rosterDeadline: Date | null;
  isSuperAdmin: boolean;
  facts: EditionLockFacts;
  now?: Date;
}

type LockKind = "delete" | "edit" | "statusGate" | "status";

const LOCK_MESSAGES: Record<LockKind, Record<string, string>> = {
  delete: {
    STATUS_NOT_DELETABLE: messages.advisory.leagueEdition.deleteStatus,
    HAS_TEAMS: messages.advisory.leagueEdition.hasTeams,
    HAS_GAMES: messages.advisory.leagueEdition.hasGames,
  },
  edit: { FINISHED_LOCKED: messages.advisory.leagueFinished },
  statusGate: {
    FINISHED_LOCKED: messages.advisory.leagueEdition.statusFinishedSuperAdminOnly,
  },
  status: {
    FINISHED_LOCKED: messages.advisory.leagueEdition.statusFinishedSuperAdminOnly,
    HAS_GAMES: messages.advisory.leagueEdition.hasGames,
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
  });
  const edit = evaluateEditionEdit({ status: input.status });
  const gate = evaluateEditionStatusGate({
    from: input.status,
    isSuperAdmin: input.isSuperAdmin,
  });

  return {
    deleteLock: del.allowed ? null : lock("delete", del.reason),
    editLock: edit.allowed ? null : lock("edit", edit.reason),
    statusLock: gate.allowed ? null : lock("statusGate", gate.reason),
    statusOptions: LEAGUE_STATUS_VALUES.map((to) => {
      const decision = evaluateEditionStatusChange({
        from: input.status,
        to,
        isSuperAdmin: input.isSuperAdmin,
        gameCount: input.facts.gameCount,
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