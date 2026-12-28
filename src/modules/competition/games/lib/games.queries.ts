import prisma from "../../../../config/db.config.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { GameStatus } from "../../../../prisma/generated/prisma/enums.ts";
import {
  jalaliToGregorianOrNull,
  tehranDayStart,
} from "../../../../utils/date.util.ts";

export const gameTeamInclude = {
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      organization: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.LeagueTeamInclude;

export type GameTeamRow = Prisma.LeagueTeamGetPayload<{
  include: typeof gameTeamInclude;
}>;

export const gameInclude = {
  group: { select: { id: true, name: true } },
  bracketSeries: {
    select: {
      id: true,
      roundNumber: true,
      slot: true,
      round: { select: { bestOf: true } },
    },
  },
  homeTeam: { include: gameTeamInclude },
  awayTeam: { include: gameTeamInclude },
  rescheduledFrom: { select: { id: true, status: true } },
  rescheduledTo: { select: { id: true, status: true } },
} satisfies Prisma.GameInclude;

export type GameRow = Prisma.GameGetPayload<{ include: typeof gameInclude }>;

export const publicCrossLeagueGameWhere: Prisma.GameWhereInput = {
  leagueEdition: {
    status: { not: "INACTIVE" },
    series: { status: "ACTIVE" },
    organizer: { status: "ACTIVE" },
  },
  OR: [
    { bracketSeriesId: null },
    { bracketSeries: { bracket: { status: "PUBLISHED" } } },
  ],
};

export const crossLeagueGameInclude = {
  ...gameInclude,
  leagueEdition: {
    select: {
      id: true,
      status: true,
      series: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          ageCategory: { select: { id: true, name: true } },
        },
      },
      ageCategoryCutoff: {
        select: {
          season: { select: { id: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.GameInclude;

export type CrossLeagueGameRow = Prisma.GameGetPayload<{
  include: typeof crossLeagueGameInclude;
}>;

export const upcomingGamesOrderBy: Prisma.GameOrderByWithRelationInput[] = [
  { scheduledDate: { sort: "asc", nulls: "last" } },
  { scheduledTime: { sort: "asc", nulls: "last" } },
  { id: "asc" },
];

export const recentResultsOrderBy: Prisma.GameOrderByWithRelationInput[] = [
  { scheduledDate: { sort: "desc", nulls: "last" } },
  { scheduledTime: { sort: "desc", nulls: "last" } },
  { id: "desc" },
];

export interface GamesListQuery {
  page: number;
  pageSize: number;
  status?: GameStatus;
  stage?: "GROUP" | "BRACKET";
  groupId?: number;
  bracketSeriesId?: number;
  leagueTeamId?: number;
  search?: string;
  resultPending?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

export function resultPendingWhere(now: Date = new Date()): Prisma.GameWhereInput {
  return {
    status: { in: ["SCHEDULED", "LIVE"] },
    scheduledDate: { lt: tehranDayStart(now) },
  };
}

export function buildGamesWhere(
  leagueEditionId: number,
  query: GamesListQuery,
  now: Date = new Date(),
): Prisma.GameWhereInput {
  const and: Prisma.GameWhereInput[] = [];
  if (query.leagueTeamId) and.push({ OR: [{ homeLeagueTeamId: query.leagueTeamId }, { awayLeagueTeamId: query.leagueTeamId }] });
  if (query.search) and.push({ OR: [
    { homeTeam: { team: { name: { contains: query.search } } } },
    { awayTeam: { team: { name: { contains: query.search } } } },
  ] });
  if (query.resultPending) and.push(resultPendingWhere(now));
  return {
    leagueEditionId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.stage === "GROUP" ? { groupId: { not: null } } : {}),
    ...(query.stage === "BRACKET" ? { bracketSeriesId: { not: null } } : {}),
    ...(query.groupId ? { groupId: query.groupId } : {}),
    ...(query.bracketSeriesId ? { bracketSeriesId: query.bracketSeriesId } : {}),
    ...(query.dateFrom || query.dateTo
      ? {
          scheduledDate: {
            ...(query.dateFrom
              ? { gte: jalaliToGregorianOrNull(query.dateFrom)! }
              : {}),
            ...(query.dateTo
              ? { lte: jalaliToGregorianOrNull(query.dateTo)! }
              : {}),
          },
        }
      : {}),
    ...(and.length ? { AND: and } : {}),
  };
}

export const gamesOrderBy: Prisma.GameOrderByWithRelationInput[] = [
  { scheduledDate: "asc" },
  { scheduledTime: "asc" },
  { id: "asc" },
];

const pairGameSelect = {
  id: true,
  homeLeagueTeamId: true,
  awayLeagueTeamId: true,
} satisfies Prisma.GameSelect;

/**
 * Non-canceled games among the teams of the given rows (a superset of the
 * rows' pairs; `notSwappedGameIds` groups by pair so extras are harmless).
 */
export function loadPairGames(
  leagueEditionId: number,
  rows: { homeLeagueTeamId: number; awayLeagueTeamId: number }[],
  client: typeof prisma | TransactionClient = prisma,
) {
  if (rows.length === 0) return Promise.resolve([]);
  const ids = [
    ...new Set(rows.flatMap((r) => [r.homeLeagueTeamId, r.awayLeagueTeamId])),
  ];
  return client.game.findMany({
    where: {
      leagueEditionId,
      groupId: { not: null },
      status: { not: "CANCELED" },
      homeLeagueTeamId: { in: ids },
      awayLeagueTeamId: { in: ids },
    },
    select: pairGameSelect,
    orderBy: { id: "asc" },
  });
}

export async function loadDependentSeriesIds(
  leagueEditionId: number,
  seriesIds: number[],
): Promise<Set<number>> {
  const uniqueIds = [...new Set(seriesIds)];
  if (uniqueIds.length === 0) return new Set();
  const series = await prisma.bracketSeries.findMany({
    where: {
      id: { in: uniqueIds },
      bracket: { leagueEditionId },
      nextSeriesId: { not: null },
    },
    select: { id: true, nextSeriesId: true },
  });
  const nextIds = [
    ...new Set(
      series
        .map((s) => s.nextSeriesId)
        .filter((id): id is number => id !== null),
    ),
  ];
  if (nextIds.length === 0) return new Set();
  const counts = await prisma.game.groupBy({
    by: ["bracketSeriesId"],
    where: {
      leagueEditionId,
      bracketSeriesId: { in: nextIds },
      status: { not: "CANCELED" },
    },
    _count: { _all: true },
  });
  const startedNextIds = new Set(
    counts
      .map((c) => c.bracketSeriesId)
      .filter((id): id is number => id !== null),
  );
  const dependent = new Set<number>();
  for (const s of series) {
    if (s.nextSeriesId !== null && startedNextIds.has(s.nextSeriesId)) {
      dependent.add(s.id);
    }
  }
  return dependent;
}

export function countGamesByStatus(leagueEditionId: number) {
  return prisma.game.groupBy({
    by: ["status"],
    where: { leagueEditionId },
    orderBy: { status: "asc" },
    _count: { _all: true },
  });
}

export function countResultPending(leagueEditionId: number, now: Date = new Date()) {
  return prisma.game.count({
    where: {
      leagueEditionId,
      ...resultPendingWhere(now),
    },
  });
}
