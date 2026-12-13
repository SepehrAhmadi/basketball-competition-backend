import type {
  GameEventType,
  GameResultType,
  GameStatus,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";

export const STAT_EVENT_TYPES = [
  "TWO_PT_MADE",
  "TWO_PT_MISS",
  "THREE_PT_MADE",
  "THREE_PT_MISS",
  "FT_MADE",
  "FT_MISS",
  "OFF_REBOUND",
  "DEF_REBOUND",
  "ASSIST",
  "STEAL",
  "BLOCK",
  "TURNOVER",
  "PERSONAL_FOUL",
] as const;

export type StatEventType = (typeof STAT_EVENT_TYPES)[number];

export const MAX_ON_COURT_PLAYERS = 5;

export interface StatCounters {
  fg2m: number;
  fg2a: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  orb: number;
  drb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
}

export interface StatDelta extends StatCounters {
  pointsDelta: number;
}

export const ZERO_STAT_COUNTERS: StatCounters = {
  fg2m: 0,
  fg2a: 0,
  fg3m: 0,
  fg3a: 0,
  ftm: 0,
  fta: 0,
  orb: 0,
  drb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  tov: 0,
  pf: 0,
};

const EVENT_DELTAS: Record<StatEventType, Partial<StatDelta>> = {
  TWO_PT_MADE: { fg2m: 1, fg2a: 1, pointsDelta: 2 },
  TWO_PT_MISS: { fg2a: 1 },
  THREE_PT_MADE: { fg3m: 1, fg3a: 1, pointsDelta: 3 },
  THREE_PT_MISS: { fg3a: 1 },
  FT_MADE: { ftm: 1, fta: 1, pointsDelta: 1 },
  FT_MISS: { fta: 1 },
  OFF_REBOUND: { orb: 1 },
  DEF_REBOUND: { drb: 1 },
  ASSIST: { ast: 1 },
  STEAL: { stl: 1 },
  BLOCK: { blk: 1 },
  TURNOVER: { tov: 1 },
  PERSONAL_FOUL: { pf: 1 },
};

export function getEventDelta(eventType: StatEventType): StatDelta {
  const partial = EVENT_DELTAS[eventType];
  return {
    ...ZERO_STAT_COUNTERS,
    pointsDelta: 0,
    ...partial,
  };
}

export function formatPeriodLabel(period: number): string {
  if (period <= 4) return `Q${period}`;
  return `OT${period - 4}`;
}

export function computePoints(s: {
  fg2m: number;
  fg3m: number;
  ftm: number;
}): number {
  return 2 * s.fg2m + 3 * s.fg3m + s.ftm;
}

export function computePct(made: number, attempted: number): number | null {
  if (attempted <= 0) return null;
  return Math.round((made / attempted) * 1000) / 10;
}

export function computeEfficiency(raw: StatCounters): number {
  const points = computePoints(raw);
  const fgm = raw.fg2m + raw.fg3m;
  const fga = raw.fg2a + raw.fg3a;
  const trb = raw.orb + raw.drb;
  return (
    points +
    trb +
    raw.ast +
    raw.stl +
    raw.blk -
    (fga - fgm + (raw.fta - raw.ftm) + raw.tov)
  );
}

export function hasNonZeroStats(raw: StatCounters): boolean {
  return (
    raw.fg2m > 0 ||
    raw.fg2a > 0 ||
    raw.fg3m > 0 ||
    raw.fg3a > 0 ||
    raw.ftm > 0 ||
    raw.fta > 0 ||
    raw.orb > 0 ||
    raw.drb > 0 ||
    raw.ast > 0 ||
    raw.stl > 0 ||
    raw.blk > 0 ||
    raw.tov > 0 ||
    raw.pf > 0
  );
}

export function didPlayerAppear(input: {
  isStarter: boolean;
  stats: StatCounters;
  hasSubInEvent?: boolean;
}): boolean {
  return (
    input.isStarter ||
    Boolean(input.hasSubInEvent) ||
    hasNonZeroStats(input.stats)
  );
}

export function computeDerivedStats(raw: StatCounters) {
  const points = computePoints(raw);
  const fgm = raw.fg2m + raw.fg3m;
  const fga = raw.fg2a + raw.fg3a;
  const trb = raw.orb + raw.drb;
  return {
    ...raw,
    points,
    fgm,
    fga,
    trb,
    fgPct: computePct(fgm, fga),
    fg2Pct: computePct(raw.fg2m, raw.fg2a),
    fg3Pct: computePct(raw.fg3m, raw.fg3a),
    ftPct: computePct(raw.ftm, raw.fta),
    eff: computeEfficiency(raw),
  };
}

export type LiveLockReason =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "NOT_LIVE"
  | "BRACKET_EXISTS"
  | "DEPENDENT_STARTED"
  | null;

export function evaluateLiveLock(input: {
  status: GameStatus;
  leagueStatus: LeagueStatus;
  bracketExists: boolean;
  dependentStarted: boolean;
}): LiveLockReason {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.leagueStatus !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (input.status !== "LIVE") return "NOT_LIVE";
  if (input.bracketExists) return "BRACKET_EXISTS";
  if (input.dependentStarted) return "DEPENDENT_STARTED";
  return null;
}

export type StatsLockReason =
  | "FINISHED"
  | "STATS_ONLY_FOR_FINISHED"
  | "FORFEIT_GAME"
  | null;

/**
 * Manual post-game box-score edits never mutate game scores or bracket outcomes,
 * so they remain allowed even when a bracket exists or dependent series started,
 * as long as the edition itself is not FINISHED and the game is a NORMAL FINISHED game.
 */
export function evaluateStatsLock(input: {
  status: GameStatus;
  resultType: GameResultType | null;
  leagueStatus: LeagueStatus;
}): StatsLockReason {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.status !== "FINISHED") return "STATS_ONLY_FOR_FINISHED";
  if (input.resultType === "FORFEIT") return "FORFEIT_GAME";
  return null;
}

export interface QuarterScoreItem {
  period: number;
  label: string;
  homeScore: number;
  awayScore: number;
  homeFouls: number;
  awayFouls: number;
}

export function computeQuarterScores(
  events: ReadonlyArray<{
    period: number;
    leagueTeamId: number;
    eventType: GameEventType;
    pointsDelta: number;
  }>,
  homeLeagueTeamId: number,
  awayLeagueTeamId: number,
  currentPeriod: number | null,
): QuarterScoreItem[] {
  let maxEventPeriod = 0;
  const byPeriod = new Map<
    number,
    { homeScore: number; awayScore: number; homeFouls: number; awayFouls: number }
  >();

  for (const ev of events) {
    if (ev.period > maxEventPeriod) maxEventPeriod = ev.period;
    let bucket = byPeriod.get(ev.period);
    if (!bucket) {
      bucket = { homeScore: 0, awayScore: 0, homeFouls: 0, awayFouls: 0 };
      byPeriod.set(ev.period, bucket);
    }
    if (ev.leagueTeamId === homeLeagueTeamId) {
      bucket.homeScore += ev.pointsDelta;
      if (ev.eventType === "PERSONAL_FOUL") bucket.homeFouls += 1;
    } else if (ev.leagueTeamId === awayLeagueTeamId) {
      bucket.awayScore += ev.pointsDelta;
      if (ev.eventType === "PERSONAL_FOUL") bucket.awayFouls += 1;
    }
  }

  const maxPeriod = Math.max(currentPeriod ?? 0, maxEventPeriod);
  if (maxPeriod === 0) return [];

  const result: QuarterScoreItem[] = [];
  for (let p = 1; p <= maxPeriod; p++) {
    const b = byPeriod.get(p) ?? {
      homeScore: 0,
      awayScore: 0,
      homeFouls: 0,
      awayFouls: 0,
    };
    result.push({
      period: p,
      label: formatPeriodLabel(p),
      ...b,
    });
  }
  return result;
}

export function computeTeamTotals(
  rows: ReadonlyArray<StatCounters>,
  currentPeriodFouls: number | null,
) {
  const sums: StatCounters = { ...ZERO_STAT_COUNTERS };
  for (const r of rows) {
    sums.fg2m += r.fg2m;
    sums.fg2a += r.fg2a;
    sums.fg3m += r.fg3m;
    sums.fg3a += r.fg3a;
    sums.ftm += r.ftm;
    sums.fta += r.fta;
    sums.orb += r.orb;
    sums.drb += r.drb;
    sums.ast += r.ast;
    sums.stl += r.stl;
    sums.blk += r.blk;
    sums.tov += r.tov;
    sums.pf += r.pf;
  }
  return {
    ...computeDerivedStats(sums),
    currentPeriodFouls,
  };
}

export interface ScoreMismatchInfo {
  homeStatsPoints: number;
  homeScore: number;
  awayStatsPoints: number;
  awayScore: number;
}

export function evaluateScoreMismatch(input: {
  homeScore: number | null;
  awayScore: number | null;
  homeStatsPoints: number;
  awayStatsPoints: number;
  hasStats: boolean;
}): ScoreMismatchInfo | null {
  if (!input.hasStats) return null;
  if (input.homeScore === null || input.awayScore === null) return null;
  if (
    input.homeStatsPoints === input.homeScore &&
    input.awayStatsPoints === input.awayScore
  ) {
    return null;
  }
  return {
    homeStatsPoints: input.homeStatsPoints,
    homeScore: input.homeScore,
    awayStatsPoints: input.awayStatsPoints,
    awayScore: input.awayScore,
  };
}

export function computeAge(
  birthDate: Date | null,
  now: Date = new Date(),
): number | null {
  if (!birthDate) return null;
  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth();
  const nowDay = now.getUTCDate();
  const bYear = birthDate.getUTCFullYear();
  const bMonth = birthDate.getUTCMonth();
  const bDay = birthDate.getUTCDate();
  let age = nowYear - bYear;
  if (nowMonth < bMonth || (nowMonth === bMonth && nowDay < bDay)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}
