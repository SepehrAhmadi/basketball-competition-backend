import { gregorianToJalali } from "../../../../utils/date.util.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type {
  GameStatus,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type {
  CrossLeagueGameRow,
  GameRow,
  GameTeamRow,
} from "./games.queries.ts";
import { buildGameLocks, buildGameWarnings } from "./games.advisories.ts";
import {
  evaluateGameActions,
  isOutsideLeaguePeriod,
  isResultPending,
  isUnscheduled,
} from "./games.rules.ts";

export interface GameTeamItem {
  leagueTeamId: number;
  team: { id: number; name: string; logoUrl: string | null };
  organization: { id: number; name: string } | null;
  teamStatus?: string;
}

export function toGameTeamItem(
  row: GameTeamRow,
  options?: { includeTeamStatus?: boolean },
): GameTeamItem {
  return {
    leagueTeamId: row.id,
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, process.env.BASE_URL),
    },
    organization: row.team.organization,
    ...(options?.includeTeamStatus ? { teamStatus: row.team.status } : {}),
  };
}

export interface PublicGameItem {
  id: number;
  status: string;
  resultType: string | null;
  group: { id: number; name: string } | null;
  bracketSeries: {
    id: number;
    roundNumber: number;
    slot: number;
    bestOf: number;
    gameNumberInSeries: number | null;
  } | null;
  homeTeam: GameTeamItem;
  awayTeam: GameTeamItem;
  scheduledDate: string | null;
  scheduledTime: string | null;
  currentPeriod: number | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerLeagueTeamId: number | null;
  forfeitLeagueTeamId: number | null;
  rescheduledFrom: { id: number; status: string } | null;
  rescheduledTo: { id: number; status: string } | null;
}

function winnerOf(row: GameRow): number | null {
  if (row.status !== "FINISHED") return null;
  if (row.homeScore === null || row.awayScore === null) return null;
  if (row.homeScore === row.awayScore) return null;
  return row.homeScore > row.awayScore
    ? row.homeLeagueTeamId
    : row.awayLeagueTeamId;
}

export function toPublicGameItem(
  row: GameRow,
  options: { includeTeamStatus: boolean },
): PublicGameItem {
  return {
    id: row.id,
    status: row.status,
    resultType: row.resultType,
    group: row.group ? { id: row.group.id, name: row.group.name } : null,
    bracketSeries: row.bracketSeries
      ? {
          id: row.bracketSeries.id,
          roundNumber: row.bracketSeries.roundNumber,
          slot: row.bracketSeries.slot,
          bestOf: row.bracketSeries.round.bestOf,
          gameNumberInSeries: row.gameNumberInSeries,
        }
      : null,
    homeTeam: toGameTeamItem(row.homeTeam, options),
    awayTeam: toGameTeamItem(row.awayTeam, options),
    scheduledDate: gregorianToJalali(row.scheduledDate),
    scheduledTime: row.scheduledTime,
    currentPeriod: row.currentPeriod,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    winnerLeagueTeamId: winnerOf(row),
    forfeitLeagueTeamId: row.forfeitLeagueTeamId,
    rescheduledFrom: row.rescheduledFrom,
    rescheduledTo: row.rescheduledTo,
  };
}

export interface AdminGameContext {
  leagueStatus: LeagueStatus;
  leagueStartDate: Date | null;
  leagueEndDate: Date | null;
  notSwappedIds: ReadonlySet<number>;
  hasBracket: boolean;
  dependentSeriesIds: ReadonlySet<number>;
}

export function toAdminGameItem(row: GameRow, ctx: AdminGameContext) {
  const actions = evaluateGameActions({
    status: row.status as GameStatus,
    leagueStatus: ctx.leagueStatus,
    hasReplacement: row.rescheduledTo !== null,
    bracketExists: row.group !== null && ctx.hasBracket,
    dependentStarted:
      row.bracketSeries !== null &&
      ctx.dependentSeriesIds.has(row.bracketSeries.id),
  });
  return {
    ...toPublicGameItem(row, {
      includeTeamStatus: ctx.leagueStatus === "FINISHED",
    }),
    resultNote: row.resultNote,
    cancelReason: row.cancelReason,
    ...buildGameLocks(actions),
    issues: buildGameWarnings({
      resultPending: isResultPending(row.status, row.scheduledDate),
      unscheduled: isUnscheduled(row.status, row.scheduledDate),
      homeAwayNotSwapped: ctx.notSwappedIds.has(row.id),
      outsideLeaguePeriod: isOutsideLeaguePeriod(
        row.scheduledDate,
        ctx.leagueStartDate,
        ctx.leagueEndDate,
      ),
    }),
  };
}

export type AdminGameItem = ReturnType<typeof toAdminGameItem>;

export interface MinimalGameTeamItem {
  leagueTeamId: number;
  teamId: number;
  name: string;
  logoUrl: string | null;
}

export interface MinimalGameLeagueInfo {
  seriesId: number;
  seriesName: string;
  editionId: number;
  ageCategory: { id: number; name: string };
  season: { id: number; name: string };
}

export interface MinimalGameItem {
  id: number;
  leagueEditionId: number;
  status: string;
  resultType: string | null;
  scheduledDate: string | null;
  scheduledTime: string | null;
  currentPeriod: number | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerLeagueTeamId: number | null;
  homeTeam: MinimalGameTeamItem;
  awayTeam: MinimalGameTeamItem;
  league: MinimalGameLeagueInfo;
}

function toMinimalGameTeam(row: GameTeamRow): MinimalGameTeamItem {
  return {
    leagueTeamId: row.id,
    teamId: row.team.id,
    name: row.team.name,
    logoUrl: getPublicFileUrl(row.team.logoUrl, process.env.BASE_URL),
  };
}

function toCrossLeagueInfo(row: CrossLeagueGameRow) {
  return {
    seriesId: row.leagueEdition.series.id,
    seriesName: row.leagueEdition.series.name,
    editionId: row.leagueEdition.id,
    ageCategory: row.leagueEdition.series.ageCategory,
    season: row.leagueEdition.ageCategoryCutoff.season,
  };
}

export function toMinimalGameItem(row: CrossLeagueGameRow): MinimalGameItem {
  return {
    id: row.id,
    leagueEditionId: row.leagueEditionId,
    status: row.status,
    resultType: row.resultType,
    scheduledDate: gregorianToJalali(row.scheduledDate),
    scheduledTime: row.scheduledTime,
    currentPeriod: row.currentPeriod,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    winnerLeagueTeamId: winnerOf(row),
    homeTeam: toMinimalGameTeam(row.homeTeam),
    awayTeam: toMinimalGameTeam(row.awayTeam),
    league: toCrossLeagueInfo(row),
  };
}

export interface CrossLeagueGameItem extends PublicGameItem {
  league: MinimalGameLeagueInfo & {
    seriesLogoUrl: string | null;
    editionStatus: string;
  };
}

export function toCrossLeagueGameItem(
  row: CrossLeagueGameRow,
): CrossLeagueGameItem {
  const base = toPublicGameItem(row, {
    includeTeamStatus: row.leagueEdition.status === "FINISHED",
  });
  return {
    ...base,
    league: {
      ...toCrossLeagueInfo(row),
      seriesLogoUrl: getPublicFileUrl(
        row.leagueEdition.series.logoUrl,
        process.env.BASE_URL,
      ),
      editionStatus: row.leagueEdition.status,
    },
  };
}
