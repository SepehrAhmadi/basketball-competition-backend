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
import { queryHomeTopLeaders } from "../reports/lib/reports.queries.ts";

async function loadLatestSeason() {
  const active = await prisma.season.findFirst({
    where: { isActive: true },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: { id: true, name: true },
  });
  if (active) return active;
  return prisma.season.findFirst({
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
    select: { id: true, name: true },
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
          teamSeasonMember: { userId: actor.userId, status: "ACTIVE" },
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

async function getHomeFeed(actor: Actor) {
  const baseUrl = process.env.BASE_URL;
  const latestSeason = await loadLatestSeason();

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
      where: { AND: [publicCrossLeagueGameWhere, { status: "LIVE" }] },
      orderBy: upcomingGamesOrderBy,
      take: 10,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findMany({
      where: { AND: [publicCrossLeagueGameWhere, { status: "SCHEDULED" }] },
      orderBy: upcomingGamesOrderBy,
      take: 5,
      include: crossLeagueGameInclude,
    }),
    prisma.game.findMany({
      where: { AND: [publicCrossLeagueGameWhere, { status: "FINISHED" }] },
      orderBy: recentResultsOrderBy,
      take: 5,
      include: crossLeagueGameInclude,
    }),
    queryHomeTopLeaders(latestSeason),
    leagueEditionsService.listPublicLeagueEditions(
      { openRegistration: true, page: 1, pageSize: 6 },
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
