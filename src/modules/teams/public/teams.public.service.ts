import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import AppError from "../../../utils/appError.ts";
import { gregorianToJalali } from "../../../utils/date.util.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { computeAge } from "../../competition/player-stats/lib/stats.rules.ts";
import { mapPlayerPositionEntries } from "../../../shared/player-positions.ts";
import {
  crossLeagueGameInclude,
  publicCrossLeagueGameWhere,
  recentResultsOrderBy,
  upcomingGamesOrderBy,
} from "../../competition/games/lib/games.queries.ts";
import { toCrossLeagueGameItem } from "../../competition/games/lib/games.mapper.ts";
import {
  querySingleTeamStats,
  queryTeamAvailableScopes,
} from "../../reports/lib/reports.queries.ts";
import type {
  PublicTeamGamesQuery,
  PublicTeamRosterQuery,
  PublicTeamScopeQuery,
} from "./teams.public.validation.ts";

async function loadActivePublicTeam(teamId: number) {
  const team = await prisma.team.findFirst({
    where: {
      id: teamId,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      foundedDate: true,
      organization: {
        select: { id: true, name: true, logoUrl: true, city: true },
      },
      ageCategory: { select: { id: true, name: true } },
    },
  });
  if (!team) {
    throw new AppError(404, messages.error.team.notFound);
  }
  return team;
}

async function assertActivePublicTeam(teamId: number) {
  const exists = await prisma.team.findFirst({
    where: {
      id: teamId,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    },
    select: { id: true },
  });
  if (!exists) {
    throw new AppError(404, messages.error.team.notFound);
  }
}

async function getPublicTeam(teamId: number) {
  const baseUrl = process.env.BASE_URL;
  const [team, recentGames, availableScopes] = await Promise.all([
    loadActivePublicTeam(teamId),
    prisma.game.findMany({
      where: {
        AND: [
          publicCrossLeagueGameWhere,
          { status: "FINISHED" },
          {
            OR: [
              { homeTeam: { teamId, status: "ACTIVE" } },
              { awayTeam: { teamId, status: "ACTIVE" } },
            ],
          },
        ],
      },
      orderBy: recentResultsOrderBy,
      take: 5,
      select: {
        homeScore: true,
        awayScore: true,
        homeTeam: { select: { teamId: true } },
      },
    }),
    queryTeamAvailableScopes(teamId),
  ]);

  const recentForm: ("W" | "L")[] = [];
  for (const g of recentGames) {
    if (
      g.homeScore === null ||
      g.awayScore === null ||
      g.homeScore === g.awayScore
    ) {
      continue;
    }
    const isHome = g.homeTeam.teamId === teamId;
    const teamScore = isHome ? g.homeScore : g.awayScore;
    const oppScore = isHome ? g.awayScore : g.homeScore;
    recentForm.push(teamScore > oppScore ? "W" : "L");
  }

  return {
    id: team.id,
    name: team.name,
    logoUrl: getPublicFileUrl(team.logoUrl, baseUrl),
    foundedDate: gregorianToJalali(team.foundedDate),
    organization: {
      id: team.organization.id,
      name: team.organization.name,
      logoUrl: getPublicFileUrl(team.organization.logoUrl, baseUrl),
      city: team.organization.city,
    },
    ageCategory: team.ageCategory,
    recentForm,
    availableScopes,
  };
}

async function getPublicTeamStats(teamId: number, query: PublicTeamScopeQuery) {
  await assertActivePublicTeam(teamId);
  return querySingleTeamStats(teamId, query);
}

async function getPublicTeamGames(teamId: number, query: PublicTeamGamesQuery) {
  await assertActivePublicTeam(teamId);

  const filters: Prisma.GameWhereInput[] = [
    publicCrossLeagueGameWhere,
    {
      OR: [
        { homeTeam: { teamId, status: "ACTIVE" } },
        { awayTeam: { teamId, status: "ACTIVE" } },
      ],
    },
  ];

  if (query.tab === "upcoming") {
    filters.push({ status: { in: ["LIVE", "SCHEDULED"] } });
  } else if (query.tab === "results") {
    filters.push({ status: "FINISHED" });
  } else {
    filters.push({ status: { in: ["LIVE", "SCHEDULED", "FINISHED"] } });
  }

  if (query.editionId !== undefined) {
    filters.push({ leagueEditionId: query.editionId });
  }
  if (
    query.seriesId !== undefined ||
    query.ageCategoryId !== undefined ||
    query.seasonId !== undefined
  ) {
    filters.push({
      leagueEdition: {
        ...(query.seriesId !== undefined ? { seriesId: query.seriesId } : {}),
        ...(query.ageCategoryId !== undefined
          ? { series: { ageCategoryId: query.ageCategoryId } }
          : {}),
        ...(query.seasonId !== undefined
          ? { ageCategoryCutoff: { seasonId: query.seasonId } }
          : {}),
      },
    });
  }

  const where: Prisma.GameWhereInput = { AND: filters };
  const orderBy =
    query.tab === "upcoming" ? upcomingGamesOrderBy : recentResultsOrderBy;

  const [rows, total] = await prisma.$transaction([
    prisma.game.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: crossLeagueGameInclude,
    }),
    prisma.game.count({ where }),
  ]);

  return {
    items: rows.map(toCrossLeagueGameItem),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getPublicTeamRoster(
  teamId: number,
  query: PublicTeamRosterQuery,
) {
  await assertActivePublicTeam(teamId);
  const baseUrl = process.env.BASE_URL;

  const seasonRows = await prisma.teamSeasonMember.findMany({
    where: {
      teamId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
    distinct: ["seasonId"],
    orderBy: [{ season: { startDate: "desc" } }, { seasonId: "desc" }],
    select: {
      season: { select: { id: true, name: true, isActive: true } },
    },
  });

  const availableSeasons = seasonRows.map((r) => r.season);
  const selectedSeason =
    query.seasonId !== undefined
      ? availableSeasons.find((s) => s.id === query.seasonId) ?? null
      : availableSeasons[0] ?? null;

  if (!selectedSeason) {
    return {
      season: null,
      availableSeasons,
      coaches: [],
      players: [],
    };
  }

  const members = await prisma.teamSeasonMember.findMany({
    where: {
      teamId,
      seasonId: selectedSeason.id,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
    orderBy: [{ isHeadCoach: "desc" }, { jerseyNumber: "asc" }, { id: "asc" }],
    select: {
      id: true,
      role: true,
      jerseyNumber: true,
      isHeadCoach: true,
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          birthDate: true,
          player: {
            select: {
              photoUrl: true,
              height: true,
              positions: { select: { position: true } },
            },
          },
          coach: { select: { photoUrl: true, degree: true } },
        },
      },
    },
  });

  const coaches = members
    .filter((m) => m.role === "COACH")
    .map((m) => ({
      userId: m.user.id,
      fullName: m.user.fullName,
      photoUrl: getPublicFileUrl(
        m.user.coach?.photoUrl ?? m.user.avatarUrl,
        baseUrl,
      ),
      isHeadCoach: m.isHeadCoach,
      degree: m.user.coach?.degree ?? null,
    }));

  const players = members
    .filter((m) => m.role === "PLAYER")
    .map((m) => ({
      userId: m.user.id,
      fullName: m.user.fullName,
      photoUrl: getPublicFileUrl(
        m.user.player?.photoUrl ?? m.user.avatarUrl,
        baseUrl,
      ),
      age: computeAge(m.user.birthDate),
      jerseyNumber: m.jerseyNumber,
      positions: mapPlayerPositionEntries(m.user.player?.positions),
      height:
        m.user.player?.height !== null && m.user.player?.height !== undefined
          ? Number(m.user.player.height)
          : null,
    }));

  return {
    season: selectedSeason,
    availableSeasons,
    coaches,
    players,
  };
}

export default {
  getPublicTeam,
  getPublicTeamStats,
  getPublicTeamGames,
  getPublicTeamRoster,
};
