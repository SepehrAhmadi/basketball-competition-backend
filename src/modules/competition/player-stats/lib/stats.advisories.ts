import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type {
  LiveLockReason,
  ScoreMismatchInfo,
  StatsLockReason,
} from "./stats.rules.ts";

export type LiveLockCode = Exclude<LiveLockReason, null>;
export type StatsLockCode = Exclude<StatsLockReason, null>;
export type ScoresheetIssueCode = "STATS_SCORE_MISMATCH" | "LINEUP_INCOMPLETE";

const LIVE_LOCK_MESSAGES: Record<LiveLockCode, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.games.leagueNotActive,
  NOT_LIVE: messages.advisory.scoresheet.notLive,
  BRACKET_EXISTS: messages.advisory.games.bracketExists,
  DEPENDENT_STARTED: messages.advisory.games.dependentStarted,
};

const STATS_LOCK_MESSAGES: Record<StatsLockCode, string> = {
  FINISHED: messages.advisory.leagueFinished,
  STATS_ONLY_FOR_FINISHED: messages.advisory.scoresheet.statsOnlyForFinished,
  FORFEIT_GAME: messages.advisory.scoresheet.forfeitNoStats,
};

export function buildLiveLock(
  reason: LiveLockReason,
): Advisory<LiveLockCode> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", LIVE_LOCK_MESSAGES[reason], {});
}

export function buildStatsLock(
  reason: StatsLockReason,
): Advisory<StatsLockCode> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", STATS_LOCK_MESSAGES[reason], {});
}

export function buildScoresheetIssues(input: {
  scoreMismatch: ScoreMismatchInfo | null;
  lineupIncomplete: boolean;
}): Advisory<ScoresheetIssueCode>[] {
  const issues: Advisory<ScoresheetIssueCode>[] = [];
  if (input.scoreMismatch) {
    issues.push(
      makeAdvisory(
        "STATS_SCORE_MISMATCH",
        "WARNING",
        messages.advisory.scoresheet.scoreMismatch,
        { ...input.scoreMismatch },
      ),
    );
  }
  if (input.lineupIncomplete) {
    issues.push(
      makeAdvisory(
        "LINEUP_INCOMPLETE",
        "WARNING",
        messages.advisory.scoresheet.lineupIncomplete,
        {},
      ),
    );
  }
  return issues;
}
