import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeAge,
  computeDerivedStats,
  computeEfficiency,
  computePoints,
  computeQuarterScores,
  computeTeamTotals,
  didPlayerAppear,
  evaluateLiveLock,
  evaluateScoreMismatch,
  evaluateStatsLock,
  formatPeriodLabel,
  getEventDelta,
  hasNonZeroStats,
  ZERO_STAT_COUNTERS,
} from "./stats.rules.ts";

describe("stats.rules", () => {
  it("formats periods Q1..Q4 and OT1+", () => {
    assert.equal(formatPeriodLabel(1), "Q1");
    assert.equal(formatPeriodLabel(4), "Q4");
    assert.equal(formatPeriodLabel(5), "OT1");
    assert.equal(formatPeriodLabel(6), "OT2");
  });

  it("computes points and derived percentages cleanly", () => {
    assert.equal(computePoints({ fg2m: 4, fg3m: 3, ftm: 1 }), 18);
    const derived = computeDerivedStats({
      ...ZERO_STAT_COUNTERS,
      fg2m: 4,
      fg2a: 7,
      fg3m: 3,
      fg3a: 6,
      ftm: 1,
      fta: 2,
      orb: 1,
      drb: 4,
    });
    assert.equal(derived.points, 18);
    assert.equal(derived.fgm, 7);
    assert.equal(derived.fga, 13);
    assert.equal(derived.trb, 5);
    assert.equal(derived.fgPct, 53.8);
    assert.equal(derived.fg2Pct, 57.1);
    assert.equal(derived.fg3Pct, 50);
    assert.equal(derived.ftPct, 50);
  });

  it("returns null percentage when attempts are zero", () => {
    const derived = computeDerivedStats(ZERO_STAT_COUNTERS);
    assert.equal(derived.fgPct, null);
    assert.equal(derived.ftPct, null);
  });

  it("maps shot events to made/attempt/point deltas", () => {
    const made3 = getEventDelta("THREE_PT_MADE");
    assert.equal(made3.fg3m, 1);
    assert.equal(made3.fg3a, 1);
    assert.equal(made3.pointsDelta, 3);

    const miss2 = getEventDelta("TWO_PT_MISS");
    assert.equal(miss2.fg2m, 0);
    assert.equal(miss2.fg2a, 1);
    assert.equal(miss2.pointsDelta, 0);
  });

  it("evaluates liveLock and statsLock precedence", () => {
    assert.equal(
      evaluateLiveLock({
        status: "LIVE",
        leagueStatus: "ACTIVE",
        bracketExists: false,
        dependentStarted: false,
      }),
      null,
    );
    assert.equal(
      evaluateLiveLock({
        status: "SCHEDULED",
        leagueStatus: "ACTIVE",
        bracketExists: false,
        dependentStarted: false,
      }),
      "NOT_LIVE",
    );
    assert.equal(
      evaluateLiveLock({
        status: "LIVE",
        leagueStatus: "FINISHED",
        bracketExists: false,
        dependentStarted: false,
      }),
      "FINISHED",
    );
    assert.equal(
      evaluateStatsLock({
        status: "FINISHED",
        resultType: "NORMAL",
        leagueStatus: "ACTIVE",
      }),
      null,
    );
    assert.equal(
      evaluateStatsLock({
        status: "FINISHED",
        resultType: "FORFEIT",
        leagueStatus: "ACTIVE",
      }),
      "FORFEIT_GAME",
    );
    assert.equal(
      evaluateStatsLock({
        status: "LIVE",
        resultType: null,
        leagueStatus: "ACTIVE",
      }),
      "STATS_ONLY_FOR_FINISHED",
    );
  });

  it("computes quarter scores and team totals across periods", () => {
    const quarters = computeQuarterScores(
      [
        { period: 1, leagueTeamId: 10, eventType: "TWO_PT_MADE", pointsDelta: 2 },
        { period: 1, leagueTeamId: 10, eventType: "PERSONAL_FOUL", pointsDelta: 0 },
        { period: 3, leagueTeamId: 20, eventType: "THREE_PT_MADE", pointsDelta: 3 },
      ],
      10,
      20,
      3,
    );
    assert.equal(quarters.length, 3);
    assert.deepEqual(quarters[0], {
      period: 1,
      label: "Q1",
      homeScore: 2,
      awayScore: 0,
      homeFouls: 1,
      awayFouls: 0,
    });
    assert.deepEqual(quarters[1], {
      period: 2,
      label: "Q2",
      homeScore: 0,
      awayScore: 0,
      homeFouls: 0,
      awayFouls: 0,
    });
    assert.equal(quarters[2].awayScore, 3);

    const totals = computeTeamTotals(
      [
        { ...ZERO_STAT_COUNTERS, fg2m: 2, fg2a: 4, pf: 2 },
        { ...ZERO_STAT_COUNTERS, fg3m: 1, fg3a: 2, pf: 1 },
      ],
      3,
    );
    assert.equal(totals.points, 7);
    assert.equal(totals.pf, 3);
    assert.equal(totals.currentPeriodFouls, 3);
  });

  it("detects score mismatch only when stats exist and totals differ", () => {
    assert.equal(
      evaluateScoreMismatch({
        homeScore: 78,
        awayScore: 72,
        homeStatsPoints: 0,
        awayStatsPoints: 0,
        hasStats: false,
      }),
      null,
    );
    assert.deepEqual(
      evaluateScoreMismatch({
        homeScore: 78,
        awayScore: 72,
        homeStatsPoints: 76,
        awayStatsPoints: 72,
        hasStats: true,
      }),
      {
        homeStatsPoints: 76,
        homeScore: 78,
        awayStatsPoints: 72,
        awayScore: 72,
      },
    );
  });

  it("computes age accurately around birthday", () => {
    const birth = new Date("2003-08-15T12:00:00.000Z");
    assert.equal(computeAge(birth, new Date("2026-08-14T12:00:00.000Z")), 22);
    assert.equal(computeAge(birth, new Date("2026-08-15T12:00:00.000Z")), 23);
  });

  it("computes efficiency (EFF) for positive, zero, and negative lines and team totals", () => {
    const positiveLine = {
      ...ZERO_STAT_COUNTERS,
      fg2m: 4,
      fg2a: 7,
      fg3m: 3,
      fg3a: 6,
      ftm: 1,
      fta: 2,
      orb: 1,
      drb: 4,
      ast: 4,
      stl: 2,
      blk: 1,
      tov: 2,
    };
    assert.equal(computeEfficiency(positiveLine), 21);
    assert.equal(computeDerivedStats(positiveLine).eff, 21);

    assert.equal(computeEfficiency(ZERO_STAT_COUNTERS), 0);
    assert.equal(computeDerivedStats(ZERO_STAT_COUNTERS).eff, 0);

    const negativeLine = {
      ...ZERO_STAT_COUNTERS,
      fg2m: 1,
      fg2a: 6,
      ftm: 0,
      fta: 2,
      tov: 3,
    };
    assert.equal(computeEfficiency(negativeLine), -8);

    const totals = computeTeamTotals([positiveLine, negativeLine], 2);
    assert.equal(totals.eff, 13);
  });

  it("evaluates non-zero stats and player appearance rules for GP", () => {
    assert.equal(hasNonZeroStats(ZERO_STAT_COUNTERS), false);
    assert.equal(
      didPlayerAppear({
        isStarter: false,
        stats: ZERO_STAT_COUNTERS,
        hasSubInEvent: false,
      }),
      false,
    );
    assert.equal(
      didPlayerAppear({
        isStarter: true,
        stats: ZERO_STAT_COUNTERS,
        hasSubInEvent: false,
      }),
      true,
    );
    assert.equal(
      didPlayerAppear({
        isStarter: false,
        stats: ZERO_STAT_COUNTERS,
        hasSubInEvent: true,
      }),
      true,
    );
    assert.equal(
      hasNonZeroStats({ ...ZERO_STAT_COUNTERS, drb: 1 }),
      true,
    );
    assert.equal(
      didPlayerAppear({
        isStarter: false,
        stats: { ...ZERO_STAT_COUNTERS, stl: 1 },
      }),
      true,
    );
    assert.equal(
      didPlayerAppear({
        isStarter: false,
        stats: { ...ZERO_STAT_COUNTERS, pf: 1 },
      }),
      true,
    );
    assert.equal(
      didPlayerAppear({
        isStarter: false,
        stats: { ...ZERO_STAT_COUNTERS, fg3a: 1 },
      }),
      true,
    );
  });
});
