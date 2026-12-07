import {
  formatMessage,
  makeAdvisory,
  type Advisory,
} from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type {
  BracketCreateDenial,
  BracketDeleteDenial,
  BracketStatusDenial,
  RoundBestOfDenial,
  SameGroupMatchup,
  SeriesAddGameDenial,
  SlotSwapDenial,
} from "./brackets.rules.ts";

export type BracketIssueCode = "BYE_SUMMARY" | "SAME_GROUP_MATCHUP";

const CREATE_LOCK_MESSAGES: Record<BracketCreateDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  FORMAT_NOT_SET: messages.advisory.brackets.formatRequired,
  ALREADY_EXISTS: messages.advisory.brackets.alreadyExists,
  GROUPS_INCOMPLETE: messages.advisory.brackets.groupsIncomplete,
  MIN_TEAMS_REQUIRED: messages.advisory.brackets.minTeamsRequired,
};

export function buildBracketCreateLock(
  reason: BracketCreateDenial | null,
): Advisory<BracketCreateDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", CREATE_LOCK_MESSAGES[reason]);
}

const DELETE_LOCK_MESSAGES: Record<BracketDeleteDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  BRACKET_STARTED: messages.advisory.brackets.started,
};

export function buildBracketDeleteLock(
  reason: BracketDeleteDenial | null,
): Advisory<BracketDeleteDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", DELETE_LOCK_MESSAGES[reason]);
}

const STATUS_LOCK_MESSAGES: Record<BracketStatusDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  BRACKET_STARTED: messages.advisory.brackets.started,
};

export function buildBracketStatusLock(
  reason: BracketStatusDenial | null,
): Advisory<BracketStatusDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", STATUS_LOCK_MESSAGES[reason]);
}

const ROUND_LOCK_MESSAGES: Record<RoundBestOfDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  ROUND_STARTED: messages.advisory.brackets.roundStarted,
  BEST_OF_TOO_SMALL: messages.advisory.brackets.bestOfTooSmall,
};

export function buildRoundBestOfLock(
  reason: RoundBestOfDenial | null,
): Advisory<RoundBestOfDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", ROUND_LOCK_MESSAGES[reason]);
}

const SWAP_LOCK_MESSAGES: Record<SlotSwapDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  SLOT_NOT_INITIAL: messages.advisory.brackets.slotNotInitial,
  SERIES_HAS_GAMES: messages.advisory.brackets.seriesHasGames,
};

export function buildSlotSwapLock(
  reason: SlotSwapDenial | null,
): Advisory<SlotSwapDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", SWAP_LOCK_MESSAGES[reason]);
}

const ADD_GAME_LOCK_MESSAGES: Record<SeriesAddGameDenial, string> = {
  FINISHED: messages.advisory.leagueFinished,
  LEAGUE_NOT_ACTIVE: messages.advisory.brackets.leagueNotActive,
  SERIES_NOT_READY: messages.advisory.brackets.seriesNotReady,
  SERIES_DECIDED: messages.advisory.brackets.seriesDecided,
  SERIES_GAME_LIMIT_REACHED: messages.advisory.brackets.seriesGameLimitReached,
};

export function buildSeriesAddGameLock(
  reason: SeriesAddGameDenial | null,
): Advisory<SeriesAddGameDenial> | null {
  if (reason === null) return null;
  return makeAdvisory(reason, "BLOCKER", ADD_GAME_LOCK_MESSAGES[reason]);
}

export function buildBracketIssues(input: {
  byeCount: number;
  firstRoundSeriesCount: number;
  sameGroupMatchups: SameGroupMatchup[];
}): Advisory<BracketIssueCode>[] {
  const issues: Advisory<BracketIssueCode>[] = [];
  if (input.byeCount > 0) {
    issues.push(
      makeAdvisory(
        "BYE_SUMMARY",
        "INFO",
        formatMessage(messages.advisory.brackets.byeSummary, {
          byes: input.byeCount,
          firstRoundSeries: input.firstRoundSeriesCount,
        }),
        {
          byes: input.byeCount,
          firstRoundSeries: input.firstRoundSeriesCount,
        },
      ),
    );
  }
  for (const matchup of input.sameGroupMatchups) {
    issues.push(
      makeAdvisory(
        "SAME_GROUP_MATCHUP",
        "WARNING",
        formatMessage(messages.advisory.brackets.sameGroupMatchup, {
          roundNumber: matchup.roundNumber,
          slot: matchup.slot,
        }),
        {
          roundNumber: matchup.roundNumber,
          slot: matchup.slot,
        },
      ),
    );
  }
  return issues;
}
