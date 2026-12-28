import prisma from "../../../config/db.config.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import { myEditionsWhere } from "../editions/lib/league-edition.my-scope.ts";
import { aggregateMyEditions } from "../editions/lib/league-edition.my-aggregate.ts";
import {
  toPublicSeriesItem,
  toMySeriesItem,
} from "./lib/league-series.mapper.ts";
import {
  buildMySeriesEntries,
  type MyEditionRow,
} from "./lib/league-series.my-list.ts";
import { publicEditionWhere } from "../editions/lib/league-edition.visibility.ts";
import { publicSeriesWhere } from "./lib/league-series.visibility.ts";
import { gregorianToJalali } from "../../../utils/date.util.ts";

/** Loads a series with active-season summaries and its newest visible edition. */
async function getPublicSeries(
  seriesId: number,
  actor: Actor,
) {
  const leagueSeries = await prisma.leagueSeries.findFirst({
    where: { id: seriesId, ...publicSeriesWhere(actor) },
    include: { ageCategory: { select: { id: true, name: true } } },
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);
  const [seasons, editions] = await Promise.all([
    prisma.season.findMany({
      where: { isActive: true, organizerId: leagueSeries.organizerId },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: { id: true, name: true, startDate: true },
    }),
    prisma.leagueEdition.findMany({
      where: {
        seriesId,
        ...publicEditionWhere(actor),
        ageCategoryCutoff: { season: { isActive: true } },
      },
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      include: {
        ageCategoryCutoff: { select: { season: { select: { id: true, name: true } } } },
        _count: {
          select: {
            teams: { where: { status: "ACTIVE", team: { status: { not: "DELETED" } } } },
          },
        },
      },
    }),
  ]);
  const latestSeason = seasons[0]
    ? { id: seasons[0].id, name: seasons[0].name }
    : null;
  const latestSeasonEdition = editions.find(
    (edition) => edition.ageCategoryCutoff.season.id === latestSeason?.id,
  ) ?? null;
  const defaultEdition = editions[0] ?? null;

  return toPublicSeriesItem(leagueSeries, {
    editionsCount: editions.length,
    latestSeason,
    latestSeasonEdition: latestSeasonEdition
      ? {
          id: latestSeasonEdition.id,
          status: latestSeasonEdition.status,
          teamsCount: latestSeasonEdition._count.teams,
          rosterDeadline: gregorianToJalali(latestSeasonEdition.rosterDeadline),
          startDate: gregorianToJalali(latestSeasonEdition.startDate),
          endDate: gregorianToJalali(latestSeasonEdition.endDate),
        }
      : null,
    defaultEdition: defaultEdition
      ? {
          id: defaultEdition.id,
          status: defaultEdition.status,
          season: defaultEdition.ageCategoryCutoff.season,
        }
      : null,
    seasons: seasons.map((season) => {
      const edition = editions.find(
        (row) => row.ageCategoryCutoff.season.id === season.id,
      );
      return {
        season: {
          ...season,
          startDate: gregorianToJalali(season.startDate)!,
        },
        edition: edition
          ? {
              id: edition.id,
              status: edition.status,
              teamsCount: edition._count.teams,
            }
          : null,
      };
    }),
  });
}

async function listPublicSeries(
  query: {
    page: number;
    pageSize: number;
    search?: string;
    ageCategoryId?: number;
    status?: "REGISTRATION" | "ACTIVE" | "FINISHED" | "NOT_HELD";
  },
  actor: Actor,
) {
  const seasons = await prisma.season.findMany({
    where: { isActive: true, organizer: { status: "ACTIVE" } },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: { id: true, name: true, organizerId: true },
  });
  const latestSeasonByOrganizer = new Map<number, { id: number; name: string }>();
  for (const season of seasons) {
    if (!latestSeasonByOrganizer.has(season.organizerId)) {
      latestSeasonByOrganizer.set(season.organizerId, {
        id: season.id,
        name: season.name,
      });
    }
  }
  const latestPairs = [...latestSeasonByOrganizer.entries()];

  const editionPublicFilter = publicEditionWhere(actor);
  let statusFilter: Prisma.LeagueSeriesWhereInput = {};
  if (query.status) {
    if (latestPairs.length === 0) {
      statusFilter = query.status === "NOT_HELD" ? {} : { id: { in: [] } };
    } else if (query.status === "NOT_HELD") {
      const organizerIdsWithSeason = latestPairs.map(([orgId]) => orgId);
      statusFilter = {
        OR: [
          { organizerId: { notIn: organizerIdsWithSeason } },
          ...latestPairs.map(([organizerId, season]) => ({
            organizerId,
            editions: {
              none: {
                ...editionPublicFilter,
                ageCategoryCutoff: { seasonId: season.id },
              },
            },
          })),
        ],
      };
    } else {
      const editionStatus = query.status;
      statusFilter = {
        OR: latestPairs.map(([organizerId, season]) => ({
          organizerId,
          editions: {
            some: {
              ...editionPublicFilter,
              status: editionStatus,
              ageCategoryCutoff: { seasonId: season.id },
            },
          },
        })),
      };
    }
  }

  const where: Prisma.LeagueSeriesWhereInput = {
    ...publicSeriesWhere(actor),
    ...(query.search ? { name: { contains: query.search } } : {}),
    ...(query.ageCategoryId ? { ageCategoryId: query.ageCategoryId } : {}),
    ...statusFilter,
  };
  const skip = (query.page - 1) * query.pageSize;

  const [series, total] = await Promise.all([
    prisma.leagueSeries.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip,
      take: query.pageSize,
      select: {
        id: true,
        organizerId: true,
        name: true,
        logoUrl: true,
        ageCategory: { select: { id: true, name: true } },
      },
    }),
    prisma.leagueSeries.count({ where }),
  ]);

  const seriesIds = series.map((item) => item.id);
  const activeSeasonEditionWhere: Prisma.LeagueEditionWhereInput = {
    seriesId: { in: seriesIds },
    ...editionPublicFilter,
    ageCategoryCutoff: { season: { isActive: true } },
  };
  const [editions, editionCounts] = seriesIds.length
    ? await Promise.all([
        prisma.leagueEdition.findMany({
          where: activeSeasonEditionWhere,
          orderBy: [
            { ageCategoryCutoff: { season: { startDate: "desc" } } },
            { id: "desc" },
          ],
          select: {
            id: true,
            seriesId: true,
            status: true,
            rosterDeadline: true,
            startDate: true,
            endDate: true,
            _count: {
              select: {
                teams: { where: { status: "ACTIVE", team: { status: { not: "DELETED" } } } },
              },
            },
            ageCategoryCutoff: {
              select: { season: { select: { id: true, name: true } } },
            },
          },
        }),
        prisma.leagueEdition.groupBy({
          by: ["seriesId"],
          where: activeSeasonEditionWhere,
          _count: { _all: true },
        }),
      ])
    : [[], []];

  const editionsBySeries = new Map<number, (typeof editions)[number][]>();
  for (const edition of editions) {
    const rows = editionsBySeries.get(edition.seriesId) ?? [];
    rows.push(edition);
    editionsBySeries.set(edition.seriesId, rows);
  }
  const countBySeries = new Map(
    editionCounts.map((row) => [row.seriesId, row._count._all]),
  );

  return {
    items: series.map((item) => {
      const latestSeason = latestSeasonByOrganizer.get(item.organizerId) ?? null;
      return toPublicSeriesItem(item, {
        editionsCount: countBySeries.get(item.id) ?? 0,
        latestSeason,
        latestSeasonEdition: latestSeason
          ? (() => {
              const edition = editionsBySeries
                .get(item.id)
                ?.find((row) => row.ageCategoryCutoff.season.id === latestSeason.id);
              return edition
                ? {
                    id: edition.id,
                    status: edition.status,
                    teamsCount: edition._count.teams,
                    rosterDeadline: gregorianToJalali(edition.rosterDeadline),
                    startDate: gregorianToJalali(edition.startDate),
                    endDate: gregorianToJalali(edition.endDate),
                  }
                : null;
            })()
          : null,
        defaultEdition: editionsBySeries.get(item.id)?.[0]
          ? {
              id: editionsBySeries.get(item.id)![0]!.id,
              status: editionsBySeries.get(item.id)![0]!.status,
              season: editionsBySeries.get(item.id)![0]!.ageCategoryCutoff.season,
            }
          : null,
      });
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function listMySeries(
  userId: number,
  query: {
    page: number;
    pageSize: number;
    status?: "PENDING_APPROVAL" | "REGISTRATION" | "ACTIVE" | "FINISHED";
    seasonId?: number;
    ageCategoryId?: number;
    search?: string;
  },
  actor: Actor,
) {
  const rows = await prisma.leagueEdition.findMany({
    where: myEditionsWhere(userId, actor, {
      status: query.status,
      seasonId: query.seasonId,
      ageCategoryId: query.ageCategoryId,
      search: query.search,
    }),
    select: {
      id: true,
      seriesId: true,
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
        select: { season: { select: { id: true, name: true, startDate: true } } },
      },
    },
  });

  const editions: MyEditionRow[] = rows.map((row) => ({
    id: row.id,
    seriesId: row.seriesId,
    status: row.status,
    series: row.series,
    season: row.ageCategoryCutoff.season,
  }));

  const aggregates = await aggregateMyEditions(
    editions.map((edition) => edition.id),
    userId,
    actor,
  );
  const entries = buildMySeriesEntries(editions, aggregates);
  const start = (query.page - 1) * query.pageSize;

  return {
    items: entries.slice(start, start + query.pageSize).map(toMySeriesItem),
    total: entries.length,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export default { getPublicSeries, listMySeries, listPublicSeries };
