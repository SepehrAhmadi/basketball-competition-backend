import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ZERO_STAT_COUNTERS } from "../../competition/player-stats/lib/stats.rules.ts";
import {
  buildPlayerStatsSummary,
  buildTeamStatsSummary,
  perGame,
  round1,
} from "./reports.rules.ts";

describe("reports.rules", () => {
  it("rounds to 1 decimal place and handles zero-game divisors safely", () => {
    assert.equal(round1(12.349), 12.3);
    assert.equal(round1(12.35), 12.4);
    assert.equal(perGame(25, 0), 0);
    assert.equal(perGame(25, 3), 8.3);
  });

  it("builds player stats summary for zero and multi-game totals", () => {
    const empty = buildPlayerStatsSummary();
    assert.equal(empty.gamesPlayed, 0);
    assert.equal(empty.gamesStarted, 0);
    assert.equal(empty.totals.points, 0);
    assert.equal(empty.totals.fgPct, null);
    assert.equal(empty.perGame.points, 0);
    assert.equal(empty.perGame.eff, 0);

    const summary = buildPlayerStatsSummary(
      {
        ...ZERO_STAT_COUNTERS,
        fg2m: 8,
        fg2a: 14,
        fg3m: 4,
        fg3a: 10,
        ftm: 5,
        fta: 6,
        orb: 2,
        drb: 8,
        ast: 7,
        stl: 3,
        blk: 1,
        tov: 4,
        pf: 5,
      },
      3,
      2,
    );
    assert.equal(summary.gamesPlayed, 3);
    assert.equal(summary.gamesStarted, 2);
    assert.equal(summary.totals.points, 33);
    assert.equal(summary.totals.trb, 10);
    assert.equal(summary.totals.eff, 37);
    assert.equal(summary.perGame.points, 11);
    assert.equal(summary.perGame.trb, 3.3);
    assert.equal(summary.perGame.eff, 12.3);
  });

  it("separates outcome games (including forfeits) from boxScoreGames for team per-game averages", () => {
    const empty = buildTeamStatsSummary({
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      forfeitLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    });
    assert.equal(empty.winPct, null);
    assert.equal(empty.ppgFor, 0);
    assert.equal(empty.pointDiff, 0);
    assert.equal(empty.perGame.trb, 0);

    const summary = buildTeamStatsSummary(
      {
        gamesPlayed: 4,
        wins: 3,
        losses: 1,
        forfeitLosses: 1,
        pointsFor: 240,
        pointsAgainst: 200,
      },
      {
        ...ZERO_STAT_COUNTERS,
        fg2m: 60,
        fg2a: 120,
        fg3m: 15,
        fg3a: 45,
        ftm: 30,
        fta: 40,
        orb: 20,
        drb: 70,
        ast: 36,
      },
      3,
    );
    assert.equal(summary.gamesPlayed, 4);
    assert.equal(summary.winPct, 75);
    assert.equal(summary.forfeitLosses, 1);
    assert.equal(summary.ppgFor, 60);
    assert.equal(summary.ppgAgainst, 50);
    assert.equal(summary.pointDiff, 10);
    assert.equal(summary.boxScoreGames, 3);
    assert.equal(summary.perGame.trb, 30);
    assert.equal(summary.perGame.ast, 12);
    assert.equal(summary.totals.fgPct, 45.5);
  });
});
