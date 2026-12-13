import {
  computeDerivedStats,
  computePct,
  ZERO_STAT_COUNTERS,
  type StatCounters,
} from "../../competition/player-stats/lib/stats.rules.ts";
import type {
  PerGameStatAverages,
  PlayerAggregateStats,
  TeamAggregateStats,
  TeamOutcomeTotals,
} from "./reports.types.ts";

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function perGame(total: number, gamesPlayed: number): number {
  if (gamesPlayed <= 0) return 0;
  return round1(total / gamesPlayed);
}

function buildPerGameAverages(
  totals: ReturnType<typeof computeDerivedStats>,
  divisor: number,
): PerGameStatAverages {
  return {
    points: perGame(totals.points, divisor),
    fgm: perGame(totals.fgm, divisor),
    fga: perGame(totals.fga, divisor),
    fg2m: perGame(totals.fg2m, divisor),
    fg2a: perGame(totals.fg2a, divisor),
    fg3m: perGame(totals.fg3m, divisor),
    fg3a: perGame(totals.fg3a, divisor),
    ftm: perGame(totals.ftm, divisor),
    fta: perGame(totals.fta, divisor),
    orb: perGame(totals.orb, divisor),
    drb: perGame(totals.drb, divisor),
    trb: perGame(totals.trb, divisor),
    ast: perGame(totals.ast, divisor),
    stl: perGame(totals.stl, divisor),
    blk: perGame(totals.blk, divisor),
    tov: perGame(totals.tov, divisor),
    pf: perGame(totals.pf, divisor),
    eff: perGame(totals.eff, divisor),
  };
}

export function buildPlayerStatsSummary(
  rawTotals: StatCounters = ZERO_STAT_COUNTERS,
  gamesPlayed = 0,
  gamesStarted = 0,
): PlayerAggregateStats {
  const totals = computeDerivedStats(rawTotals);
  return {
    gamesPlayed,
    gamesStarted,
    totals,
    perGame: buildPerGameAverages(totals, gamesPlayed),
  };
}

export function buildTeamStatsSummary(
  outcomes: TeamOutcomeTotals,
  boxTotals: StatCounters = ZERO_STAT_COUNTERS,
  boxScoreGames = 0,
): TeamAggregateStats {
  const totals = computeDerivedStats(boxTotals);
  const ppgFor = perGame(outcomes.pointsFor, outcomes.gamesPlayed);
  const ppgAgainst = perGame(outcomes.pointsAgainst, outcomes.gamesPlayed);
  return {
    gamesPlayed: outcomes.gamesPlayed,
    wins: outcomes.wins,
    losses: outcomes.losses,
    winPct: computePct(outcomes.wins, outcomes.gamesPlayed),
    forfeitLosses: outcomes.forfeitLosses,
    pointsFor: outcomes.pointsFor,
    pointsAgainst: outcomes.pointsAgainst,
    ppgFor,
    ppgAgainst,
    pointDiff:
      outcomes.gamesPlayed > 0
        ? round1(
            (outcomes.pointsFor - outcomes.pointsAgainst) / outcomes.gamesPlayed,
          )
        : 0,
    boxScoreGames,
    totals,
    perGame: buildPerGameAverages(totals, boxScoreGames),
  };
}
