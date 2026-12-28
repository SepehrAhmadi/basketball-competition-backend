import prisma from "../../../../config/db.config.ts";
import { messages } from "../../../../language/message.ts";
import AppError from "../../../../utils/appError.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { computeAge } from "../../../competition/player-stats/lib/stats.rules.ts";
import { mapPlayerPositionEntries } from "../../../../shared/player-positions.ts";
import {
  queryPlayerAvailableScopes,
  queryPlayerGameLog,
  querySinglePlayerStats,
} from "../../../reports/lib/reports.queries.ts";
import type {
  PublicUserGameLogQuery,
  PublicUserScopeQuery,
} from "./users.public.validation.ts";

async function assertActivePublicUser(userId: number) {
  const exists = await prisma.user.findFirst({
    where: { id: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!exists) {
    throw new AppError(404, messages.error.user.notFound);
  }
}

async function getPublicUser(userId: number) {
  const baseUrl = process.env.BASE_URL;
  const user = await prisma.user.findFirst({
    where: { id: userId, status: "ACTIVE" },
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      birthDate: true,
      roles: { select: { role: true } },
      player: {
        select: {
          photoUrl: true,
          height: true,
          positions: { select: { position: true } },
        },
      },
      coach: { select: { photoUrl: true, degree: true } },
      referee: { select: { photoUrl: true, licenseLevel: true } },
      managedOrganizations: {
        where: { organization: { status: "ACTIVE" } },
        select: {
          organization: {
            select: { id: true, name: true, logoUrl: true, city: true },
          },
        },
      },
      teamMemberships: {
        where: {
          status: "ACTIVE",
          team: { status: "ACTIVE", organization: { status: "ACTIVE" } },
        },
        orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
        select: {
          role: true,
          jerseyNumber: true,
          isHeadCoach: true,
          joinedAt: true,
          team: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              ageCategory: { select: { id: true, name: true } },
              organization: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }

  const [availableScopes, statSample] = await Promise.all([
    queryPlayerAvailableScopes(userId),
    prisma.playerGameStat.findFirst({
      where: {
        leagueTeamMember: {
          status: "ACTIVE",
          userId,
          leagueTeam: { status: "ACTIVE" },
        },
        game: {
          status: "FINISHED",
          resultType: "NORMAL",
          leagueEdition: {
            status: { not: "INACTIVE" },
            series: { status: "ACTIVE" },
            organizer: { status: "ACTIVE" },
          },
        },
      },
      select: { id: true },
    }),
  ]);

  const rawPhoto =
    user.player?.photoUrl ??
    user.coach?.photoUrl ??
    user.referee?.photoUrl ??
    user.avatarUrl;

  return {
    id: user.id,
    fullName: user.fullName,
    photoUrl: getPublicFileUrl(rawPhoto, baseUrl),
    age: computeAge(user.birthDate),
    roles: user.roles.map((r) => r.role),
    player: user.player
      ? {
          positions: mapPlayerPositionEntries(user.player.positions),
          height:
            user.player.height !== null && user.player.height !== undefined
              ? Number(user.player.height)
              : null,
        }
      : null,
    coach: user.coach ? { degree: user.coach.degree } : null,
    referee: user.referee ? { licenseLevel: user.referee.licenseLevel } : null,
    managedOrganizations: user.managedOrganizations.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      logoUrl: getPublicFileUrl(m.organization.logoUrl, baseUrl),
      city: m.organization.city,
    })),
    careerHistory: user.teamMemberships.map((m) => ({
      role: m.role,
      jerseyNumber: m.jerseyNumber,
      isHeadCoach: m.isHeadCoach,
      joinedAt: m.joinedAt.toISOString(),
      team: {
        id: m.team.id,
        name: m.team.name,
        logoUrl: getPublicFileUrl(m.team.logoUrl, baseUrl),
        ageCategory: m.team.ageCategory,
      },
      organization: m.team.organization,
    })),
    hasPlayerStats: statSample !== null,
    availableScopes,
  };
}

async function getPublicUserStats(userId: number, query: PublicUserScopeQuery) {
  await assertActivePublicUser(userId);
  return querySinglePlayerStats(userId, query);
}

async function getPublicUserGameLog(
  userId: number,
  query: PublicUserGameLogQuery,
) {
  await assertActivePublicUser(userId);
  return queryPlayerGameLog(
    userId,
    {
      seasonId: query.seasonId,
      ageCategoryId: query.ageCategoryId,
      seriesId: query.seriesId,
      editionId: query.editionId,
    },
    { page: query.page, pageSize: query.pageSize },
  );
}

export default {
  getPublicUser,
  getPublicUserStats,
  getPublicUserGameLog,
};
