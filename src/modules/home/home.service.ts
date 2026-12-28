import prisma from "../../config/db.config.ts";
import type { Actor } from "../../authz/actor.ts";
import type { Prisma } from "../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../utils/getFileUrl.ts";
import { myLeagueTeamConditions } from "../leagues/editions/lib/league-edition.my-scope.ts";
import leagueEditionsService from "../leagues/editions/services/league-editions.service.ts";
import {
  crossLeagueGameInclude,
  publicCrossLeagueGameWhere,
  recentResultsOrderBy,
  upcomingGamesOrderBy,
} from "../competition/games/lib/games.queries.ts";
import { toMinimalGameItem } from "../competition/games/lib/games.mapper.ts";
import {
  computeDerivedStats,
  didPlayerAppear,
} from "../competition/player-stats/lib/stats.rules.ts";
import {
  currentJalaliYearRange,
  jalaliToGregorianOrNull,
  trailingDaysRange,
} from "../../utils/date.util.ts";
import { queryHomeTopLeaders } from "../reports/lib/reports.queries.ts";
import type { HomeQuery } from "./home.validation.ts";

async function loadOrganizerSeason(organizerId: number, seasonId?: number) {
  if (seasonId !== undefined) {
    return prisma.season.findFirst({
      where: { id: seasonId, organizerId, organizer: { status: "ACTIVE" } },
      select: { id: true, name: true },
    });
  }
  const active = await prisma.season.findFirst({
    where: { organizerId, isActive: true, organizer: { status: "ACTIVE" } },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: { id: true, name: true },
  });
  if (active) return active;
  return prisma.season.findFirst({
    where: { organizerId, organizer: { status: "ACTIVE" } },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: { id: true, name: true },
  });
}

function isTopLeadersEmpty(leaders: {
  topEff: unknown;
  topScorer: unknown;
  topRebounder: unknown;
  topAssister: unknown;
}): boolean {
  return (
    leaders.topEff === null &&
    leaders.topScorer === null &&
    leaders.topRebounder === null &&
    leaders.topAssister === null
  );
}

async function resolveHomeTopLeaders(query: HomeQuery) {
  const explicitFrom = jalaliToGregorianOrNull(query.dateFrom) ?? undefined;
  const explicitTo = jalaliToGregorianOrNull(query.dateTo) ?? undefined;
  const hasExplicitDates =
    explicitFrom !== undefined || explicitTo !== undefined;

  const baseLocationScope = {
    organizerId: query.organizerId,
    province: query.province,
    city: query.city,
  };

  if (query.organizerId !== undefined) {
    const selectedSeason =
      query.seasonId !== undefined || !hasExplicitDates
        ? await loadOrganizerSeason(query.organizerId, query.seasonId)
        : null;

    // If caller passed a seasonId that does not belong to organizerId,
    // pass seasonId through so SQL returns empty rather than leaking another tenant.
    const scopedSeasonId = selectedSeason?.id ?? query.seasonId;

    return queryHomeTopLeaders({
      season: selectedSeason,
      scope: {
        ...baseLocationScope,
        seasonId: scopedSeasonId,
        dateFrom: explicitFrom,
        dateTo: explicitTo,
      },
      period: hasExplicitDates
        ? { dateFrom: query.dateFrom ?? null, dateTo: query.dateTo ?? null }
        : null,
    });
  }

  if (hasExplicitDates) {
    return queryHomeTopLeaders({
      season: null,
      scope: {
        ...baseLocationScope,
        dateFrom: explicitFrom,
        dateTo: explicitTo,
      },
      period: {
        dateFrom: query.dateFrom ?? null,
        dateTo: query.dateTo ?? null,
      },
    });
  }

  const jalaliYear = currentJalaliYearRange();
  const yearLeaders = await queryHomeTopLeaders({
    season: null,
    scope: {
      ...baseLocationScope,
      dateFrom: jalaliYear.dateFrom,
      dateTo: jalaliYear.dateTo,
    },
    period: {
      dateFrom: jalaliYear.jalaliFrom,
      dateTo: jalaliYear.jalaliTo,
    },
  });

  if (!isTopLeadersEmpty(yearLeaders)) {
    return yearLeaders;
  }

  const fallback = trailingDaysRange(365);
  return queryHomeTopLeaders({
    season: null,
    scope: {
      ...baseLocationScope,
      dateFrom: fallback.dateFrom,
      dateTo: fallback.dateTo,
    },
    period: {
      dateFrom: fallback.jalaliFrom,
      dateTo: fallback.jalaliTo,
    },
  });
}

async function loadMyStatus(actor: Actor) {
  if (actor.userId === null) return null;

  const myTeams = await prisma.leagueTeam.findMany({
    where: myLeagueTeamConditions(actor.userId, actor),
    select: { id: true },
  });
  const myLeagueTeamIds = myTeams.map((t) => t.id);
  if (myLeagueTeamIds.length === 0) return null;

  const baseWhere: Prisma.GameWhereInput = {
    AND: [
      publicCrossLeagueGameWhere,
      {
        OR: [
          { homeLeagueTeamId: { in: myLeagueTeamIds } },
          { awayLeagueTeamId: { in: myLeagueTeamIds } },
        ],
      },
    ],
  };

  const [liveRow, nextRow, lastRow] = await Promise.all([
    prisma.game.findFirst({
      where: { AND: [baseWhere, { status: "LIVE" }] },
      orderBy: upcomingGamesOrderBy,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findFirst({
      where: { AND: [baseWhere, { status: "SCHEDULED" }] },
      orderBy: upcomingGamesOrderBy,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findFirst({
      where: { AND: [baseWhere, { status: "FINISHED" }] },
      orderBy: recentResultsOrderBy,
      include: crossLeagueGameInclude,
    }),
  ]);

  if (!liveRow && !nextRow && !lastRow) return null;

  let myPlayerStats: {
    points: number;
    trb: number;
    ast: number;
    eff: number;
  } | null = null;

  if (lastRow && lastRow.resultType === "NORMAL") {
    const stat = await prisma.playerGameStat.findFirst({
      where: {
        gameId: lastRow.id,
        leagueTeamMember: {
          status: "ACTIVE",
          userId: actor.userId,
        },
      },
    });
    if (stat) {
      let hasSubInEvent = false;
      if (!stat.isStarter) {
        const subIn = await prisma.gameEvent.findFirst({
          where: {
            gameId: lastRow.id,
            leagueTeamMemberId: stat.leagueTeamMemberId,
            eventType: "SUB_IN",
          },
          select: { id: true },
        });
        hasSubInEvent = subIn !== null;
      }
      if (
        didPlayerAppear({
          isStarter: stat.isStarter,
          stats: stat,
          hasSubInEvent,
        })
      ) {
        const derived = computeDerivedStats(stat);
        myPlayerStats = {
          points: derived.points,
          trb: derived.trb,
          ast: derived.ast,
          eff: derived.eff,
        };
      }
    }
  }

  return {
    liveGame: liveRow ? toMinimalGameItem(liveRow) : null,
    nextGame: nextRow ? toMinimalGameItem(nextRow) : null,
    lastGame: lastRow
      ? {
          ...toMinimalGameItem(lastRow),
          myPlayerStats,
        }
      : null,
  };
}

async function getHomeFeed(actor: Actor, query: HomeQuery = {}) {
  const baseUrl = process.env.BASE_URL;
  const gameFilterClauses: Prisma.GameWhereInput[] = [publicCrossLeagueGameWhere];

  if (
    query.organizerId !== undefined ||
    query.province !== undefined ||
    query.city !== undefined
  ) {
    gameFilterClauses.push({
      leagueEdition: {
        ...(query.organizerId !== undefined
          ? { organizerId: query.organizerId }
          : {}),
        organizer: {
          status: "ACTIVE",
          ...(query.province !== undefined ? { province: query.province } : {}),
          ...(query.city !== undefined ? { city: query.city } : {}),
        },
      },
    });
  }
  const baseGameWhere: Prisma.GameWhereInput =
    gameFilterClauses.length === 1
      ? gameFilterClauses[0]!
      : { AND: gameFilterClauses };

  const [
    myStatus,
    liveRows,
    upcomingRows,
    recentResultRows,
    topLeaders,
    openRegistrationsPage,
    orgRows,
  ] = await Promise.all([
    loadMyStatus(actor),
    prisma.game.findMany({
      where: { AND: [baseGameWhere, { status: "LIVE" }] },
      orderBy: upcomingGamesOrderBy,
      take: 10,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findMany({
      where: { AND: [baseGameWhere, { status: "SCHEDULED" }] },
      orderBy: upcomingGamesOrderBy,
      take: 5,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findMany({
      where: { AND: [baseGameWhere, { status: "FINISHED" }] },
      orderBy: recentResultsOrderBy,
      take: 5,
      include: crossLeagueGameInclude,
    }),
    resolveHomeTopLeaders(query),
    leagueEditionsService.listPublicLeagueEditions(
      {
        openRegistration: true,
        organizerId: query.organizerId,
        province: query.province,
        city: query.city,
        page: 1,
        pageSize: 6,
      },
      actor,
    ),
    prisma.organization.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ teams: { _count: "desc" } }, { id: "asc" }],
      take: 10,
      select: {
        id: true,
        name: true,
        logoUrl: true,
        city: true,
        _count: { select: { teams: { where: { status: "ACTIVE" } } } },
      },
    }),
  ]);

  return {
    myStatus,
    liveGames: liveRows.map(toMinimalGameItem),
    upcomingGames: upcomingRows.map(toMinimalGameItem),
    recentResults: recentResultRows.map(toMinimalGameItem),
    topLeaders,
    openRegistrations: openRegistrationsPage.items,
    featuredOrganizations: orgRows.map((o) => ({
      entityType: "ORGANIZATION" as const,
      id: o.id,
      name: o.name,
      logoUrl: getPublicFileUrl(o.logoUrl, baseUrl),
      city: o.city,
      activeTeamsCount: o._count.teams,
    })),
  };
}

export default { getHomeFeed };
