import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import { myEditionsWhere } from "../editions/lib/league-edition.my-scope.ts";
import { aggregateMyEditions } from "../editions/lib/league-edition.my-aggregate.ts";
import {
  mapLatestEdition,
  toPublicSeriesItem,
  toMySeriesItem,
} from "./lib/league-series.mapper.ts";
import {
  buildMySeriesEntries,
  type MyEditionRow,
} from "./lib/league-series.my-list.ts";

/**
 * Public "open the latest/running edition by default" endpoint.
 * INACTIVE editions are hidden from non-admins, so the count and
 * `latestEdition` follow that visibility.
 */
async function getPublicSeries(
  seriesId: number,
  actor: Actor,
) {
  const leagueSeries = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
    include: { ageCategory: { select: { id: true, name: true } } },
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);

  const visibleWhere = actor.isAdmin
    ? { seriesId }
    : { seriesId, status: { not: "INACTIVE" as const } };

  const [editionsCount, latest] = await Promise.all([
    prisma.leagueEdition.count({ where: visibleWhere }),
    prisma.leagueEdition.findFirst({
      where: visibleWhere,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      select: {
        id: true,
        status: true,
        ageCategoryCutoff: {
          select: { season: { select: { id: true, name: true } } },
        },
      },
    }),
  ]);

  return toPublicSeriesItem(leagueSeries, {
    editionsCount,
    latestEdition: mapLatestEdition(latest),
  });
}

async function listMySeries(
  userId: number,
  query: { page: number; pageSize: number },
  actor: Actor,
) {
  const rows = await prisma.leagueEdition.findMany({
    where: myEditionsWhere(userId, actor),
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
  const rolesByEdition = new Map(
    [...aggregates].map(([editionId, aggregate]) => [editionId, aggregate.roles]),
  );
  const entries = buildMySeriesEntries(editions, rolesByEdition);
  const start = (query.page - 1) * query.pageSize;

  return {
    items: entries.slice(start, start + query.pageSize).map(toMySeriesItem),
    total: entries.length,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export default { getPublicSeries, listMySeries };
