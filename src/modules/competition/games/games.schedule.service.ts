import prisma from "../../../config/db.config.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import {
  crossLeagueGameInclude,
  publicCrossLeagueGameWhere,
  recentResultsOrderBy,
  upcomingGamesOrderBy,
} from "./lib/games.queries.ts";
import { toCrossLeagueGameItem } from "./lib/games.mapper.ts";
import type { ScheduleQuery } from "./games.schedule.validation.ts";

function buildScheduleFilterWhere(query: {
  ageCategoryId?: number;
  seriesId?: number;
  editionId?: number;
}): Prisma.GameWhereInput {
  const filters: Prisma.GameWhereInput[] = [publicCrossLeagueGameWhere];
  if (query.editionId !== undefined) {
    filters.push({ leagueEditionId: query.editionId });
  }
  if (query.seriesId !== undefined || query.ageCategoryId !== undefined) {
    filters.push({
      leagueEdition: {
        ...(query.seriesId !== undefined ? { seriesId: query.seriesId } : {}),
        ...(query.ageCategoryId !== undefined
          ? { series: { ageCategoryId: query.ageCategoryId } }
          : {}),
      },
    });
  }
  return { AND: filters };
}

async function getPublicSchedule(query: ScheduleQuery) {
  const baseWhere = buildScheduleFilterWhere(query);

  if (query.tab === "results") {
    const where: Prisma.GameWhereInput = {
      AND: [baseWhere, { status: "FINISHED" }],
    };
    const [rows, total] = await prisma.$transaction([
      prisma.game.findMany({
        where,
        orderBy: recentResultsOrderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: crossLeagueGameInclude,
      }),
      prisma.game.count({ where }),
    ]);

    return {
      tab: "results" as const,
      results: {
        items: rows.map(toCrossLeagueGameItem),
        total,
        page: query.page,
        pageSize: query.pageSize,
      },
    };
  }

  const upcomingWhere: Prisma.GameWhereInput = {
    AND: [baseWhere, { status: "SCHEDULED" }],
  };

  const [liveRows, upcomingRows, upcomingTotal] = await prisma.$transaction([
    query.page === 1
      ? prisma.game.findMany({
          where: { AND: [baseWhere, { status: "LIVE" }] },
          orderBy: upcomingGamesOrderBy,
          take: 20,
          include: crossLeagueGameInclude,
        })
      : prisma.game.findMany({
          where: { id: -1 },
          include: crossLeagueGameInclude,
        }),
    prisma.game.findMany({
      where: upcomingWhere,
      orderBy: upcomingGamesOrderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: crossLeagueGameInclude,
    }),
    prisma.game.count({ where: upcomingWhere }),
  ]);

  return {
    tab: "upcoming" as const,
    live: liveRows.map(toCrossLeagueGameItem),
    upcoming: {
      items: upcomingRows.map(toCrossLeagueGameItem),
      total: upcomingTotal,
      page: query.page,
      pageSize: query.pageSize,
    },
  };
}

export default { getPublicSchedule };
