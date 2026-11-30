import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import {
  mapLatestEdition,
  toPublicSeriesItem,
} from "./lib/league-series.mapper.ts";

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

export default { getPublicSeries };
