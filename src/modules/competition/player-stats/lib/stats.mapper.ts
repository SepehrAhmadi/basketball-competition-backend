import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type { GameEvent, PlayerGameStat } from "../../../../prisma/generated/prisma/client.ts";
import type { GameResultType, GameStatus, PlayerPosition } from "../../../../prisma/generated/prisma/enums.ts";
import { mapPlayerPositionEntries } from "../../../../shared/player-positions.ts";
import type { CompetitionEdition } from "../../lib/competition.access.ts";
import { toEditionSummary } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import type { GameRow } from "../../games/lib/games.queries.ts";
import { toAdminGameItem, toPublicGameItem } from "../../games/lib/games.mapper.ts";
import type { EligiblePlayerRow } from "./stats.queries.ts";
import {
  buildLiveLock,
  buildScoresheetIssues,
  buildStatsLock,
} from "./stats.advisories.ts";
import {
  computeAge,
  computeDerivedStats,
  computeQuarterScores,
  computeTeamTotals,
  evaluateLiveLock,
  evaluateScoreMismatch,
  evaluateStatsLock,
  formatPeriodLabel,
  MAX_ON_COURT_PLAYERS,
  ZERO_STAT_COUNTERS,
} from "./stats.rules.ts";

export interface PlayerSummary {
  leagueTeamMemberId: number;
  userId: number;
  fullName: string;
  photoUrl: string | null;
  age: number | null;
  positions: PlayerPosition[];
  height: number | null;
  jerseyNumber: number | null;
}

export function toPlayerSummary(row: EligiblePlayerRow): PlayerSummary {
  const { user } = row.teamSeasonMember;
  const rawPhoto = user.player?.photoUrl ?? user.avatarUrl;
  return {
    leagueTeamMemberId: row.id,
    userId: user.id,
    fullName: user.fullName,
    photoUrl: getPublicFileUrl(rawPhoto, process.env.BASE_URL),
    age: computeAge(user.birthDate),
    positions: mapPlayerPositionEntries(user.player?.positions),
    height:
      user.player?.height !== null && user.player?.height !== undefined
        ? Number(user.player.height)
        : null,
    jerseyNumber: row.teamSeasonMember.jerseyNumber,
  };
}

function statToCounters(stat: PlayerGameStat | undefined) {
  if (!stat) return { ...ZERO_STAT_COUNTERS };
  return {
    fg2m: stat.fg2m,
    fg2a: stat.fg2a,
    fg3m: stat.fg3m,
    fg3a: stat.fg3a,
    ftm: stat.ftm,
    fta: stat.fta,
    orb: stat.orb,
    drb: stat.drb,
    ast: stat.ast,
    stl: stat.stl,
    blk: stat.blk,
    tov: stat.tov,
    pf: stat.pf,
  };
}

function toBoxScoreRow(
  player: PlayerSummary,
  stat: PlayerGameStat | undefined,
) {
  return {
    ...player,
    isStarter: stat?.isStarter ?? false,
    isOnCourt: stat?.isOnCourt ?? false,
    ...computeDerivedStats(statToCounters(stat)),
  };
}

export type BoxScoreRow = ReturnType<typeof toBoxScoreRow>;

function sortBoxScore(rows: BoxScoreRow[]): BoxScoreRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (a.isStarter !== b.isStarter) return a.isStarter ? -1 : 1;
    const jA = a.jerseyNumber ?? 999;
    const jB = b.jerseyNumber ?? 999;
    if (jA !== jB) return jA - jB;
    return a.leagueTeamMemberId - b.leagueTeamMemberId;
  });
}

function sortRoster(rows: BoxScoreRow[]): BoxScoreRow[] {
  return [...rows].sort((a, b) => {
    if (a.isOnCourt !== b.isOnCourt) return a.isOnCourt ? -1 : 1;
    const jA = a.jerseyNumber ?? 999;
    const jB = b.jerseyNumber ?? 999;
    if (jA !== jB) return jA - jB;
    return a.fullName.localeCompare(b.fullName, "fa");
  });
}

function buildCoreScoresheet(input: {
  leagueEdition: CompetitionEdition;
  game: GameRow;
  players: EligiblePlayerRow[];
  stats: PlayerGameStat[];
  events: GameEvent[];
}) {
  const { leagueEdition, game, players, stats, events } = input;
  const statByMember = new Map(stats.map((s) => [s.leagueTeamMemberId, s]));
  const playerByMember = new Map(players.map((p) => [p.id, p]));

  const homeStatRows: BoxScoreRow[] = [];
  const awayStatRows: BoxScoreRow[] = [];
  const homeRosterRows: BoxScoreRow[] = [];
  const awayRosterRows: BoxScoreRow[] = [];

  for (const member of players) {
    const stat = statByMember.get(member.id);
    const isActive =
      member.status === "ACTIVE" && member.teamSeasonMember.status === "ACTIVE";
    const summary = toPlayerSummary(member);
    const row = toBoxScoreRow(summary, stat);

    if (isActive || stat) {
      if (member.leagueTeamId === game.homeLeagueTeamId) {
        homeStatRows.push(row);
        homeRosterRows.push(row);
      } else if (member.leagueTeamId === game.awayLeagueTeamId) {
        awayStatRows.push(row);
        awayRosterRows.push(row);
      }
    }
  }

  const quarterScores = computeQuarterScores(
    events,
    game.homeLeagueTeamId,
    game.awayLeagueTeamId,
    game.currentPeriod,
  );
  const currentQuarter =
    game.currentPeriod !== null
      ? quarterScores.find((q) => q.period === game.currentPeriod) ?? null
      : null;

  const homeBox = sortBoxScore(homeStatRows);
  const awayBox = sortBoxScore(awayStatRows);
  const homeTotals = computeTeamTotals(homeBox, currentQuarter?.homeFouls ?? null);
  const awayTotals = computeTeamTotals(awayBox, currentQuarter?.awayFouls ?? null);

  const isLive = game.status === "LIVE";
  const onCourt = isLive
    ? {
        home: sortRoster(homeRosterRows.filter((r) => r.isOnCourt)),
        away: sortRoster(awayRosterRows.filter((r) => r.isOnCourt)),
      }
    : { home: [], away: [] };

  return {
    edition: toEditionSummary(leagueEdition),
    quarterScores,
    onCourt,
    teamStats: { home: homeTotals, away: awayTotals },
    boxScore: { home: homeBox, away: awayBox },
    rosters: {
      home: sortRoster(homeRosterRows),
      away: sortRoster(awayRosterRows),
    },
    playerByMember,
    homeTotals,
    awayTotals,
  };
}

export function toPublicScoresheet(input: {
  leagueEdition: CompetitionEdition;
  game: GameRow;
  players: EligiblePlayerRow[];
  stats: PlayerGameStat[];
  events: GameEvent[];
}) {
  const core = buildCoreScoresheet(input);
  return {
    edition: core.edition,
    game: toPublicGameItem(input.game, {
      includeTeamStatus: input.leagueEdition.status === "FINISHED",
    }),
    quarterScores: core.quarterScores,
    onCourt: core.onCourt,
    teamStats: core.teamStats,
    boxScore: core.boxScore,
  };
}

export function toAdminScoresheet(input: {
  leagueEdition: CompetitionEdition;
  game: GameRow;
  players: EligiblePlayerRow[];
  stats: PlayerGameStat[];
  events: GameEvent[];
  notSwappedIds: ReadonlySet<number>;
  bracketExists: boolean;
  dependentSeriesIds: ReadonlySet<number>;
}) {
  const core = buildCoreScoresheet(input);
  const dependentStarted =
    input.game.bracketSeries !== null &&
    input.dependentSeriesIds.has(input.game.bracketSeries.id);

  const adminGame = toAdminGameItem(input.game, {
    leagueStatus: input.leagueEdition.status,
    leagueStartDate: input.leagueEdition.startDate,
    leagueEndDate: input.leagueEdition.endDate,
    notSwappedIds: input.notSwappedIds,
    hasBracket: input.bracketExists,
    dependentSeriesIds: input.dependentSeriesIds,
  });

  const liveLock = buildLiveLock(
    evaluateLiveLock({
      status: input.game.status as GameStatus,
      leagueStatus: input.leagueEdition.status,
      bracketExists: input.game.group !== null && input.bracketExists,
      dependentStarted,
    }),
  );

  const statsLock = buildStatsLock(
    evaluateStatsLock({
      status: input.game.status as GameStatus,
      resultType: input.game.resultType as GameResultType | null,
      leagueStatus: input.leagueEdition.status,
    }),
  );

  const scoreMismatch = evaluateScoreMismatch({
    homeScore: input.game.homeScore,
    awayScore: input.game.awayScore,
    homeStatsPoints: core.homeTotals.points,
    awayStatsPoints: core.awayTotals.points,
    hasStats: input.stats.length > 0,
  });

  const lineupIncomplete =
    input.game.status === "LIVE" &&
    (core.onCourt.home.length !== MAX_ON_COURT_PLAYERS ||
      core.onCourt.away.length !== MAX_ON_COURT_PLAYERS);

  const recentEvents = [...input.events]
    .reverse()
    .slice(0, 50)
    .map((ev) => {
      const member = core.playerByMember.get(ev.leagueTeamMemberId);
      return {
        id: ev.id,
        period: ev.period,
        periodLabel: formatPeriodLabel(ev.period),
        leagueTeamId: ev.leagueTeamId,
        leagueTeamMemberId: ev.leagueTeamMemberId,
        jerseyNumber: member?.teamSeasonMember.jerseyNumber ?? null,
        playerName: member?.teamSeasonMember.user.fullName ?? "",
        eventType: ev.eventType,
        pointsDelta: ev.pointsDelta,
        createdAt: ev.createdAt.toISOString(),
      };
    });

  return {
    edition: core.edition,
    game: adminGame,
    quarterScores: core.quarterScores,
    onCourt: core.onCourt,
    teamStats: core.teamStats,
    boxScore: core.boxScore,
    rosters: core.rosters,
    recentEvents,
    hasLiveEvents: input.events.length > 0,
    liveLock,
    statsLock,
    issues: buildScoresheetIssues({ scoreMismatch, lineupIncomplete }),
  };
}
