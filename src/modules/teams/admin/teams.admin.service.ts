import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import {
  assertTeamDeletable,
  loadTeamDeleteDenial,
  loadTeamDeleteDenials,
} from "../lib/team.locks.ts";
import { buildTeamLock } from "../lib/team.advisories.ts";
import { toPublicTeam } from "../lib/team.mapper.ts";
import {
  assertAgeCategoryExists,
  evaluatePlayerAgeAdvisory,
  formatRosterAgeCategory,
  loadTeamSeasonCutoff,
} from "../lib/team.age.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { jalaliPatchValue } from "../../../utils/date.util.ts";
import { makeAdvisory } from "../../../shared/advisory.ts";
import { ROSTER_LOCKING_LEAGUE_STATUSES } from "../../leagues/editions/lib/league-edition.rules.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";

const baseUrl = process.env.BASE_URL;

export interface AdminCreateTeamInput {
  organizationId: number;
  ageCategoryId?: number | null;
  name: string;
  foundedDate?: string | null;
  status?: "ACTIVE" | "INACTIVE";
}

export interface AdminUpdateTeamInput {
  organizationId?: number;
  ageCategoryId?: number | null;
  name?: string;
  foundedDate?: string | null;
  status?: "ACTIVE" | "INACTIVE";
}

export interface AdminListTeamsQuery {
  page: number;
  pageSize: number;
  organizationId?: number;
  ageCategoryId?: number;
  status?: "ACTIVE" | "INACTIVE" | "DELETED" | "ALL";
  search?: string;
}

export interface AdminRosterQuery {
  page: number;
  pageSize: number;
  seasonId: number;
  role?: "COACH" | "PLAYER";
  search?: string;
}

async function assertActiveOrganization(organizationId: number) {
  const organization = await prisma.organization.findFirst({
    where: { id: organizationId, status: { not: "DELETED" } },
  });
  if (!organization) {
    throw new AppError(404, messages.error.team.organizationNotFound);
  }
  return organization;
}

async function adminListTeams(query: AdminListTeamsQuery) {
  const where: Prisma.TeamWhereInput = {};

  if (!query.status || query.status === "ALL") {
    if (!query.status) where.status = { not: "DELETED" };
  } else {
    where.status = query.status;
  }

  if (query.organizationId) {
    where.organizationId = query.organizationId;
  }

  if (query.ageCategoryId) {
    where.ageCategoryId = query.ageCategoryId;
  }

  if (query.search?.trim()) {
    where.name = { contains: query.search.trim() };
  }

  const [items, total] = await prisma.$transaction([
    prisma.team.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        organization: { select: { id: true, name: true } },
        ageCategory: { select: { id: true, name: true } },
      },
    }),
    prisma.team.count({ where }),
  ]);

  const denials = await loadTeamDeleteDenials(items.map((i) => i.id));
  return {
    items: items.map((item) => ({
      ...toPublicTeam(item),
      lock: buildTeamLock(denials.get(item.id) ?? null),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function adminGetTeamById(teamId: number) {
  const team = await prisma.team.findFirst({
    where: { id: teamId },
    include: {
      organization: { select: { id: true, name: true } },
      ageCategory: { select: { id: true, name: true } },
    },
  });
  if (!team) throw new AppError(404, messages.error.team.notFound);
  const denial = await loadTeamDeleteDenial(teamId);
  return { ...toPublicTeam(team), lock: buildTeamLock(denial) };
}

async function adminCreateTeam(data: AdminCreateTeamInput) {
  await assertActiveOrganization(data.organizationId);
  if (data.ageCategoryId != null) {
    await assertAgeCategoryExists(data.ageCategoryId);
  }

  const foundedDate = jalaliPatchValue(data.foundedDate);

  const team = await prisma.team.create({
    data: {
      organizationId: data.organizationId,
      ...(data.ageCategoryId !== undefined && { ageCategoryId: data.ageCategoryId }),
      name: data.name,
      status: data.status ?? "ACTIVE",
      ...(foundedDate !== undefined && { foundedDate }),
    },
    include: {
      organization: { select: { id: true, name: true } },
      ageCategory: { select: { id: true, name: true } },
    },
  });
  return toPublicTeam(team);
}

async function adminUpdateTeam(teamId: number, data: AdminUpdateTeamInput) {
  const team = await prisma.team.findFirst({ where: { id: teamId } });
  if (!team) {
    throw new AppError(404, messages.error.team.notFound);
  }
  if (team.status === "DELETED") {
    throw new AppError(400, messages.error.team.alreadyDeleted);
  }

  if (data.organizationId !== undefined && data.organizationId !== team.organizationId) {
    await assertActiveOrganization(data.organizationId);
  }
  if (data.ageCategoryId != null) {
    await assertAgeCategoryExists(data.ageCategoryId);
  }

  const foundedDate = jalaliPatchValue(data.foundedDate);
  const transferred =
    data.organizationId !== undefined && data.organizationId !== team.organizationId;

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.team.update({
      where: { id: teamId },
      data: {
        ...(data.organizationId !== undefined && { organizationId: data.organizationId }),
        ...(data.ageCategoryId !== undefined && { ageCategoryId: data.ageCategoryId }),
        ...(data.name !== undefined && { name: data.name }),
        ...(data.status !== undefined && { status: data.status }),
        ...(foundedDate !== undefined && { foundedDate }),
      },
      include: {
        organization: { select: { id: true, name: true } },
        ageCategory: { select: { id: true, name: true } },
      },
    });
    if (transferred) {
      await tx.teamSeasonMember.updateMany({
        where: { teamId },
        data: { organizationId: result.organizationId },
      });
    }
    return result;
  });

  return toPublicTeam(updated);
}

async function adminDeleteTeam(teamId: number) {
  const team = await prisma.team.findFirst({ where: { id: teamId } });
  if (!team) throw new AppError(404, messages.error.team.notFound);
  if (team.status === "DELETED") throw new AppError(400, messages.error.team.alreadyDeleted);
  await assertTeamDeletable(teamId);
  return prisma.team.update({ where: { id: teamId }, data: { status: "DELETED" } });
}

async function adminRestoreTeam(teamId: number) {
  const team = await prisma.team.findFirst({ where: { id: teamId } });
  if (!team) throw new AppError(404, messages.error.team.notFound);
  if (team.status !== "DELETED") throw new AppError(400, messages.error.team.notDeleted);
  const restored = await prisma.team.update({
    where: { id: teamId },
    data: { status: "ACTIVE" },
    include: {
      organization: { select: { id: true, name: true } },
      ageCategory: { select: { id: true, name: true } },
    },
  });
  return toPublicTeam(restored);
}

// ACTIVE members only — status is hardcoded, never client-supplied.
async function adminGetRoster(teamId: number, query: AdminRosterQuery) {
  const [team, season] = await Promise.all([
    prisma.team.findFirst({
      where: { id: teamId, status: { not: "DELETED" } },
      include: { ageCategory: { select: { id: true, name: true } } },
    }),
    prisma.season.findFirst({ where: { id: query.seasonId } }),
  ]);
  if (!team) throw new AppError(404, messages.error.team.notFound);
  if (!season) throw new AppError(404, messages.error.team.seasonNotFound);

  const minBirthDate = await loadTeamSeasonCutoff(team.ageCategoryId, season.id);
  const ageCategory = formatRosterAgeCategory(team.ageCategory, minBirthDate);

  const where: Prisma.TeamSeasonMemberWhereInput = { teamId, seasonId: season.id, status: "ACTIVE" };
  if (query.role) where.role = query.role;

  const search = query.search?.trim();
  if (search) {
    const orConditions: Prisma.TeamSeasonMemberWhereInput[] = [
      { user: { fullName: { contains: search } } },
      { user: { phone: { contains: search } } },
    ];
    const asNumber = Number(search);
    if (Number.isInteger(asNumber) && asNumber >= 0 && asNumber <= 99) {
      orConditions.push({ jerseyNumber: asNumber });
    }
    where.OR = orConditions;
  }

  const [items, total] = await prisma.$transaction([
    prisma.teamSeasonMember.findMany({
      where,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        user: { select: { id: true, fullName: true, phone: true, avatarUrl: true, birthDate: true } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.teamSeasonMember.count({ where }),
  ]);

  const memberIds = items.map((m) => m.id);
  const lockedRows = memberIds.length
    ? await prisma.leagueTeamMember.findMany({
        where: {
          teamSeasonMemberId: { in: memberIds },
          status: "ACTIVE",
          leagueTeam: {
            status: "ACTIVE",
            leagueEdition: { status: { in: [...ROSTER_LOCKING_LEAGUE_STATUSES] } },
          },
        },
        select: { teamSeasonMemberId: true },
        distinct: ["teamSeasonMemberId"],
      })
    : [];
  const lockedMemberIds = new Set(lockedRows.map((r) => r.teamSeasonMemberId));

  return {
    team: { id: team.id, name: team.name },
    season: { id: season.id, name: season.name },
    ageCategory,
    items: items.map((m) => {
      const { birthDate, ...publicUser } = m.user;
      return {
        id: m.id,
        userId: m.userId,
        role: m.role,
        jerseyNumber: m.jerseyNumber,
        isHeadCoach: m.isHeadCoach,
        createdAt: m.createdAt,
        ageAdvisory: evaluatePlayerAgeAdvisory(m.role, birthDate, minBirthDate),
        lock: lockedMemberIds.has(m.id)
          ? makeAdvisory("IN_ACTIVE_LEAGUE", "BLOCKER", messages.error.team.memberInActiveLeague)
          : null,
        user: {
          ...publicUser,
          avatarUrl: getPublicFileUrl(publicUser.avatarUrl, baseUrl),
        },
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export default {
  adminListTeams,
  adminGetTeamById,
  adminCreateTeam,
  adminUpdateTeam,
  adminDeleteTeam,
  adminRestoreTeam,
  adminGetRoster,
};
