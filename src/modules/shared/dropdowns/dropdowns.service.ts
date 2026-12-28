import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import {
  OrganizationStatus,
  Role,
  TeamStatus,
  TeamMemberRole,
  UserStatus,
  LeagueSeriesStatus,
  type LeagueStatus,
} from "../../../prisma/generated/prisma/enums.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { visibleLeagueTeamWhere } from "../../leagues/editions/lib/league-edition.mapper.ts";
import {
  resolveLeagueStatuses,
  buildLeagueEditionLabel,
  buildLeagueSeriesLabel,
} from "./lib/league-dropdown.rules.ts";
import {
  evaluatePlayerAgeAdvisory,
  loadTeamSeasonCutoff,
} from "../../teams/lib/team.age.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerWhere,
  type TenantScope,
} from "../../../authz/tenant-scope.ts";

const ORGANIZATION_STATUS_LABELS_FA: Record<OrganizationStatus, string> = {
  ACTIVE: "فعال",
  INACTIVE: "غیرفعال",
  DELETED: "حذف‌شده",
};

const TEAM_STATUS_LABELS_FA: Record<TeamStatus, string> = {
  ACTIVE: "فعال",
  INACTIVE: "غیرفعال",
  DELETED: "حذف‌شده",
};

const TEAM_MEMBER_ROLE_LABELS_FA: Record<TeamMemberRole, string> = {
  COACH: "مربی",
  PLAYER: "بازیکن",
};

const USER_STATUS_LABELS_FA: Record<UserStatus, string> = {
  ACTIVE: "فعال",
  INACTIVE: "غیرفعال",
  SUSPENDED: "مسدود",
  DELETED: "حذف‌شده",
};

const LEAGUE_SERIES_STATUS_LABELS_FA: Record<LeagueSeriesStatus, string> = {
  ACTIVE: "فعال",
  INACTIVE: "غیرفعال",
};

const SEASON_STATUS_OPTIONS = [
  { value: "ACTIVE", label: "فعال" },
  { value: "INACTIVE", label: "غیرفعال" },
] as const;

function getOrganizationStatuses(includeAll = false) {
  const list = (Object.values(OrganizationStatus) as OrganizationStatus[]).map((value) => ({
    value,
    label: ORGANIZATION_STATUS_LABELS_FA[value],
  }));
  return includeAll ? [{ value: "ALL", label: "همه" }, ...list] : list;
}

function getTeamStatuses(includeAll = false) {
  const list = (Object.values(TeamStatus) as TeamStatus[]).map((value) => ({
    value,
    label: TEAM_STATUS_LABELS_FA[value],
  }));
  return includeAll ? [{ value: "ALL", label: "همه" }, ...list] : list;
}

function getTeamMemberRoles() {
  return (Object.values(TeamMemberRole) as TeamMemberRole[]).map((value) => ({
    value,
    label: TEAM_MEMBER_ROLE_LABELS_FA[value],
  }));
}

function getUserStatuses() {
  return (Object.values(UserStatus) as UserStatus[]).map((value) => ({
    value,
    label: USER_STATUS_LABELS_FA[value],
  }));
}

function getSeasonStatuses() {
  return SEASON_STATUS_OPTIONS.map((item) => ({ ...item }));
}

function getLeagueSeriesStatuses() {
  return (Object.values(LeagueSeriesStatus) as LeagueSeriesStatus[]).map((value) => ({
    value,
    label: LEAGUE_SERIES_STATUS_LABELS_FA[value],
  }));
}

interface SearchQuery {
  search?: string;
  organizationId?: number;
  role?: Role;
  page: number;
  pageSize: number;
}

async function getOrganizationsDropdown(query: SearchQuery) {
  const where: Prisma.OrganizationWhereInput = { status: { not: "DELETED" } };
  if (query.search?.trim()) {
    where.name = { contains: query.search.trim() };
  }
  const [items, total] = await prisma.$transaction([
    prisma.organization.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true, status: true },
    }),
    prisma.organization.count({ where }),
  ]);
  return {
    items: items.map((o) => ({ value: o.id, label: o.name, status: o.status })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getTeamsDropdown(query: SearchQuery) {
  const where: Prisma.TeamWhereInput = { status: { not: "DELETED" } };
  if (query.organizationId) where.organizationId = query.organizationId;
  if (query.search?.trim()) {
    where.name = { contains: query.search.trim() };
  }
  const [items, total] = await prisma.$transaction([
    prisma.team.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true, organizationId: true, ageCategoryId: true },
    }),
    prisma.team.count({ where }),
  ]);
  return {
    items: items.map((t) => ({
      value: t.id,
      label: t.name,
      organizationId: t.organizationId,
      ageCategoryId: t.ageCategoryId,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getSeasonsDropdown(
  query: SearchQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const where: Prisma.SeasonWhereInput = { ...organizerWhere(scope) };
  if (query.search?.trim()) {
    where.name = { contains: query.search.trim() };
  }
  const [items, total] = await prisma.$transaction([
    prisma.season.findMany({
      where,
      orderBy: [{ isActive: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true, isActive: true },
    }),
    prisma.season.count({ where }),
  ]);
  return {
    items: items.map((s) => ({ value: s.id, label: s.name, isActive: s.isActive })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getPublicSeasonsDropdown(query: SearchQuery) {
  const where: Prisma.SeasonWhereInput = {
    isActive: true,
    organizer: { status: "ACTIVE" },
  };
  if (query.search?.trim()) where.name = { contains: query.search.trim() };
  const [items, total] = await prisma.$transaction([
    prisma.season.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true, isActive: true, organizerId: true },
    }),
    prisma.season.count({ where }),
  ]);
  return {
    items: items.map((season) => ({
      value: season.id,
      label: season.name,
      isActive: season.isActive,
      organizerId: season.organizerId,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

interface UsersDropdownQuery extends SearchQuery {
  ageCategoryId?: number;
  seasonId?: number;
  teamId?: number;
  onlyEligible?: boolean;
}

// General user options: ACTIVE users, optionally filtered by domain role.
// Omit role to return users with any role.
async function getUsersDropdown(query: UsersDropdownQuery) {
  const minBirthDate =
    query.ageCategoryId && query.seasonId
      ? await loadTeamSeasonCutoff(query.ageCategoryId, query.seasonId)
      : null;

  const where: Prisma.UserWhereInput = { status: "ACTIVE" };
  if (query.role) {
    where.roles = { some: { role: query.role } };
  }
  if (query.search?.trim()) {
    const search = query.search.trim();
    where.OR = [{ fullName: { contains: search } }, { phone: { contains: search } }];
  }
  if (minBirthDate && query.onlyEligible === true) {
    where.birthDate = { gte: minBirthDate };
  }

  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        fullName: true,
        phone: true,
        birthDate: true,
        roles: { select: { role: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  const userIds = items.map((u) => u.id);
  const memberRoleFilter =
    query.role === "COACH" || query.role === "PLAYER" ? query.role : undefined;

  const memberUserIds = new Set<number>();
  const pendingInviteUserIds = new Set<number>();
  const otherTeamsByUserId = new Map<number, { id: number; name: string }[]>();

  if (query.teamId && userIds.length > 0) {
    const now = new Date();
    const [teamMembers, pendingInvites] = await Promise.all([
      prisma.teamMember.findMany({
        where: {
          userId: { in: userIds },
          status: "ACTIVE",
          team: { status: { not: "DELETED" } },
        },
        select: {
          userId: true,
          teamId: true,
          role: true,
          team: { select: { id: true, name: true } },
        },
      }),
      prisma.membershipRequest.findMany({
        where: {
          teamId: query.teamId,
          status: "PENDING",
          targetUserId: { in: userIds },
          ...(memberRoleFilter ? { role: memberRoleFilter } : {}),
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { targetUserId: true },
      }),
    ]);

    for (const m of teamMembers) {
      if (
        m.teamId === query.teamId &&
        (!memberRoleFilter || m.role === memberRoleFilter)
      ) {
        memberUserIds.add(m.userId);
        continue;
      }
      if (m.teamId !== query.teamId) {
        const list = otherTeamsByUserId.get(m.userId) ?? [];
        if (!list.some((t) => t.id === m.team.id)) {
          list.push({ id: m.team.id, name: m.team.name });
        }
        otherTeamsByUserId.set(m.userId, list);
      }
    }

    for (const inv of pendingInvites) {
      pendingInviteUserIds.add(inv.targetUserId);
    }
  }

  return {
    items: items.map((u) => {
      const teamRelation: "MEMBER" | "PENDING_INVITE" | null = query.teamId
        ? memberUserIds.has(u.id)
          ? "MEMBER"
          : pendingInviteUserIds.has(u.id)
            ? "PENDING_INVITE"
            : null
        : null;

      return {
        value: u.id,
        label: `${u.fullName} (${u.phone})`,
        roles: u.roles.map((r) => r.role),
        ageAdvisory: minBirthDate
          ? evaluatePlayerAgeAdvisory("PLAYER", u.birthDate, minBirthDate)
          : null,
        teamRelation,
        otherSeasonTeams: otherTeamsByUserId.get(u.id) ?? [],
      };
    }),
    cutoffDefined: minBirthDate !== null,
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getAgeCategoriesDropdown(query: SearchQuery) {
  const where: Prisma.AgeCategoryWhereInput = {};
  if (query.search?.trim()) {
    where.name = { contains: query.search.trim() };
  }
  const [items, total] = await prisma.$transaction([
    prisma.ageCategory.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true },
    }),
    prisma.ageCategory.count({ where }),
  ]);
  return {
    items: items.map((c) => ({ value: c.id, label: c.name })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

interface AdminLeagueEditionDropdownQuery {
  search?: string;
  seasonId?: number;
  ageCategoryId?: number;
  seriesId?: number;
  status?: LeagueStatus;
  page: number;
  pageSize: number;
}

// Admin/organizer: every status is visible, including INACTIVE drafts.
async function getLeagueEditionsDropdown(
  query: AdminLeagueEditionDropdownQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const where: Prisma.LeagueEditionWhereInput = {
    ...organizerWhere(scope),
    status: { in: [...resolveLeagueStatuses(query.status)] },
  };
  if (query.seriesId) where.seriesId = query.seriesId;
  if (query.search) where.series = { name: { contains: query.search } };
  if (query.seasonId || query.ageCategoryId) {
    where.ageCategoryCutoff = {
      ...(query.seasonId ? { seasonId: query.seasonId } : {}),
      ...(query.ageCategoryId ? { ageCategoryId: query.ageCategoryId } : {}),
    };
  }

  const [items, total] = await prisma.$transaction([
    prisma.leagueEdition.findMany({
      where,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        seriesId: true,
        status: true,
        series: { select: { name: true } },
        ageCategoryCutoff: {
          select: {
            seasonId: true,
            ageCategoryId: true,
            season: { select: { name: true } },
            ageCategory: { select: { name: true } },
          },
        },
      },
    }),
    prisma.leagueEdition.count({ where }),
  ]);

  return {
    items: items.map((leagueEdition) => ({
      value: leagueEdition.id,
      label: buildLeagueEditionLabel({
        seriesName: leagueEdition.series.name,
        seasonName: leagueEdition.ageCategoryCutoff.season.name,
        ageCategoryName: leagueEdition.ageCategoryCutoff.ageCategory.name,
      }),
      status: leagueEdition.status,
      seasonId: leagueEdition.ageCategoryCutoff.seasonId,
      ageCategoryId: leagueEdition.ageCategoryCutoff.ageCategoryId,
      seriesId: leagueEdition.seriesId,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

interface AdminLeagueSeriesDropdownQuery {
  search?: string;
  ageCategoryId?: number;
  status?: LeagueSeriesStatus;
  page: number;
  pageSize: number;
}

// Admin/organizer: league identity options for series/edition selectors.
async function getLeagueSeriesDropdown(
  query: AdminLeagueSeriesDropdownQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const where: Prisma.LeagueSeriesWhereInput = { ...organizerWhere(scope) };
  if (query.search) where.name = { contains: query.search };
  if (query.ageCategoryId) where.ageCategoryId = query.ageCategoryId;
  if (query.status) where.status = query.status;

  const [items, total] = await prisma.$transaction([
    prisma.leagueSeries.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        name: true,
        status: true,
        ageCategoryId: true,
        ageCategory: { select: { name: true } },
      },
    }),
    prisma.leagueSeries.count({ where }),
  ]);

  return {
    items: items.map((series) => ({
      value: series.id,
      label: buildLeagueSeriesLabel({
        name: series.name,
        ageCategoryName: series.ageCategory.name,
      }),
      status: series.status,
      ageCategoryId: series.ageCategoryId,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

interface AdminLeagueGroupsDropdownQuery {
  leagueEditionId: number;
  search?: string;
  page: number;
  pageSize: number;
}

async function getLeagueGroupsDropdown(
  query: AdminLeagueGroupsDropdownQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await prisma.leagueEdition.findFirst({
    where: { id: query.leagueEditionId, ...organizerWhere(scope) },
    select: { status: true },
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  const where: Prisma.GroupWhereInput = {
    leagueEditionId: query.leagueEditionId,
    ...(query.search ? { name: { contains: query.search } } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.group.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, name: true },
    }),
    prisma.group.count({ where }),
  ]);
  return {
    items: items.map((g) => ({ value: g.id, label: g.name })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

interface AdminLeagueTeamsDropdownQuery extends AdminLeagueGroupsDropdownQuery {
  groupId?: number;
}

async function getLeagueTeamsDropdown(
  query: AdminLeagueTeamsDropdownQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await prisma.leagueEdition.findFirst({
    where: { id: query.leagueEditionId, ...organizerWhere(scope) },
    select: { status: true },
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  const where: Prisma.LeagueTeamWhereInput = {
    ...visibleLeagueTeamWhere(query.leagueEditionId, leagueEdition.status, query.search),
    ...(query.groupId ? { groupTeam: { groupId: query.groupId } } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.leagueTeam.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        team: { select: { name: true, organization: { select: { name: true } } } },
        groupTeam: { select: { groupId: true } },
      },
    }),
    prisma.leagueTeam.count({ where }),
  ]);
  return {
    items: items.map((lt) => ({
      value: lt.id,
      label: lt.team.name,
      organizationName: lt.team.organization?.name ?? null,
      groupId: lt.groupTeam?.groupId ?? null,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export default {
  getOrganizationStatuses,
  getTeamStatuses,
  getTeamMemberRoles,
  getUserStatuses,
  getSeasonStatuses,
  getLeagueSeriesStatuses,
  getOrganizationsDropdown,
  getTeamsDropdown,
  getSeasonsDropdown,
  getPublicSeasonsDropdown,
  getUsersDropdown,
  getAgeCategoriesDropdown,
  getLeagueEditionsDropdown,
  getLeagueSeriesDropdown,
  getLeagueGroupsDropdown,
  getLeagueTeamsDropdown,
};
