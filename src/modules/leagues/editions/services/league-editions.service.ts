import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { gregorianToJalali } from "../../../../utils/date.util.ts";
import {
  leagueEditionInclude,
  toLeagueEditionResponse,
} from "../lib/league-edition.mapper.ts";
import {
  buildAccess,
  groupRowsByTeam,
  loadLeagueEditionContext,
  loadMyRosterRows,
  rolesForTeam,
  sortRoles,
  type LeagueRole,
} from "../lib/league-edition.access.ts";
import { leagueEditionPolicy, leagueTeamPolicy } from "../league-editions.policy.ts";

interface PublicLeagueEditionListQuery {
  page: number;
  pageSize: number;
  status?: "REGISTRATION" | "ACTIVE" | "FINISHED";
  seasonId?: number;
  ageCategoryId?: number;
  seriesId?: number;
  search?: string;
}

async function listPublicLeagueEditions(
  query: PublicLeagueEditionListQuery,
  actor: Actor,
) {
  // Reads use the stored status; promotion is owned by the background job.
  const where: Prisma.LeagueEditionWhereInput = {
    status: query.status ?? { not: "INACTIVE" },
  };
  if (query.seriesId) where.seriesId = query.seriesId;
  if (query.seasonId || query.ageCategoryId) {
    where.ageCategoryCutoff = {
      ...(query.seasonId ? { seasonId: query.seasonId } : {}),
      ...(query.ageCategoryId ? { ageCategoryId: query.ageCategoryId } : {}),
    };
  }
  const search = query.search?.trim();
  if (search) where.series = { name: { contains: search } };

  const [items, total] = await prisma.$transaction([
    prisma.leagueEdition.findMany({
      where,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueEditionInclude,
    }),
    prisma.leagueEdition.count({ where }),
  ]);

  return {
    items: items.map((row) => ({
      ...toLeagueEditionResponse(row),
      can: leagueEditionPolicy(actor, {
        status: row.status,
        rosterDeadline: row.rosterDeadline,
      }),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getPublicLeagueEdition(editionId: number, actor: Actor) {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    include: leagueEditionInclude,
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  // Matches loadLeagueEditionContext + leagueEditionPolicy.view: INACTIVE is
  // hidden from everyone except admins (admins normally use /admin, this is
  // just consistency).
  if (leagueEdition.status === "INACTIVE" && !actor.isAdmin)
    throw new AppError(404, messages.error.leagueEdition.notFound);
  return {
    ...toLeagueEditionResponse(leagueEdition),
    can: leagueEditionPolicy(actor, {
      status: leagueEdition.status,
      rosterDeadline: leagueEdition.rosterDeadline,
    }),
  };
}

interface MyLeagueEditionsQuery {
  page: number;
  pageSize: number;
  status?: "REGISTRATION" | "ACTIVE" | "FINISHED";
}

/** Conditions under which a league team is "mine" (manager of its org, or selected in its roster). */
function myLeagueTeamConditions(
  userId: number,
  actor: Actor,
): Prisma.LeagueTeamWhereInput {
  const branches: Prisma.LeagueTeamWhereInput[] = [];
  if (actor.managedOrgIds.size > 0)
    branches.push({ team: { organizationId: { in: [...actor.managedOrgIds] } } });
  branches.push({
    members: {
      some: {
        status: "ACTIVE",
        teamSeasonMember: { userId, status: "ACTIVE" },
      },
    },
  });
  return {
    status: "ACTIVE",
    team: { status: { not: "DELETED" } },
    OR: branches,
  };
}

async function listMyLeagueEditions(
  userId: number,
  query: MyLeagueEditionsQuery,
  actor: Actor,
) {
  // Reads use the stored status; promotion is owned by the background job.
  const where: Prisma.LeagueEditionWhereInput = {
    status: query.status ?? { not: "INACTIVE" },
    teams: { some: myLeagueTeamConditions(userId, actor) },
  };

  const [editions, total] = await prisma.$transaction([
    prisma.leagueEdition.findMany({
      where,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueEditionInclude,
    }),
    prisma.leagueEdition.count({ where }),
  ]);

  const editionIds = editions.map((e) => e.id);
  const [managedTeams, rosterRows] =
    editionIds.length === 0
      ? [[], []]
      : await Promise.all([
          actor.managedOrgIds.size === 0
            ? Promise.resolve([])
            : prisma.leagueTeam.findMany({
                where: {
                  leagueEditionId: { in: editionIds },
                  status: "ACTIVE",
                  team: {
                    status: { not: "DELETED" },
                    organizationId: { in: [...actor.managedOrgIds] },
                  },
                },
                select: { id: true, leagueEditionId: true },
              }),
          loadMyRosterRows(userId, { leagueEditionIds: editionIds }),
        ]);

  const aggregates = new Map<
    number,
    { roles: Set<LeagueRole>; teamIds: Set<number> }
  >();
  const entryFor = (editionId: number) => {
    let entry = aggregates.get(editionId);
    if (!entry) {
      entry = { roles: new Set(), teamIds: new Set() };
      aggregates.set(editionId, entry);
    }
    return entry;
  };
  for (const t of managedTeams) {
    const entry = entryFor(t.leagueEditionId);
    entry.roles.add("MANAGER");
    entry.teamIds.add(t.id);
  }
  for (const row of rosterRows) {
    const entry = entryFor(row.leagueEditionId);
    entry.roles.add(
      row.role === "COACH" && row.isHeadCoach ? "HEAD_COACH" : row.role,
    );
    entry.teamIds.add(row.leagueTeamId);
  }

  return {
    items: editions.map((leagueEdition) => {
      const entry = aggregates.get(leagueEdition.id);
      return {
        edition: toLeagueEditionResponse(leagueEdition),
        myRoles: entry ? sortRoles(entry.roles) : [],
        myTeamsCount: entry ? entry.teamIds.size : 0,
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function listMyTeams(editionId: number, actor: Actor) {
  const leagueEdition = await loadLeagueEditionContext(editionId, actor);
  const userId = actor.userId!;

  const leagueTeams = await prisma.leagueTeam.findMany({
    where: { leagueEditionId: editionId, ...myLeagueTeamConditions(userId, actor) },
    orderBy: [{ id: "asc" }],
    include: {
      team: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          organization: { select: { id: true, name: true } },
        },
      },
      _count: { select: { members: { where: { status: "ACTIVE" } } } },
    },
  });

  const rows = await loadMyRosterRows(userId, {
    leagueTeamIds: leagueTeams.map((lt) => lt.id),
  });
  const byTeam = groupRowsByTeam(rows);

  const items = leagueTeams.map((lt) => {
    const rowsForTeam = byTeam.get(lt.id) ?? [];
    const orgId = lt.team.organization.id;
    const access = buildAccess(actor, orgId, rowsForTeam, leagueEdition.seasonId);
    return {
      leagueTeamId: lt.id,
      team: {
        id: lt.team.id,
        name: lt.team.name,
        logoUrl: getPublicFileUrl(lt.team.logoUrl, process.env.BASE_URL),
      },
      organization: lt.team.organization,
      myRoles: rolesForTeam(actor, orgId, rowsForTeam),
      membersCount: lt._count.members,
      can: leagueTeamPolicy(leagueEdition, access),
    };
  });

  return {
    edition: {
      id: leagueEdition.id,
      series: leagueEdition.series,
      season: { id: leagueEdition.seasonId, name: leagueEdition.seasonName },
      status: leagueEdition.status,
      rosterDeadline: gregorianToJalali(leagueEdition.rosterDeadline),
    },
    items,
    total: items.length,
  };
}

async function getLeagueTeamDetail(
  editionId: number,
  leagueTeamId: number,
  actor: Actor,
) {
  const leagueEdition = await loadLeagueEditionContext(editionId, actor);
  const includeDeleted = leagueEdition.status === "FINISHED";
  const leagueTeam = await prisma.leagueTeam.findFirst({
    where: {
      id: leagueTeamId,
      leagueEditionId: editionId,
      status: "ACTIVE",
      ...(includeDeleted ? {} : { team: { status: { not: "DELETED" } } }),
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          status: true,
          organization: { select: { id: true, name: true } },
        },
      },
      groupTeam: {
        select: { group: { select: { id: true, name: true } } },
      },
    },
  });
  if (!leagueTeam) throw new AppError(404, messages.error.leagueTeam.notFound);

  const [coaches, players, rows] = await Promise.all([
    prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        teamSeasonMember: { role: "COACH" },
      },
    }),
    prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        teamSeasonMember: { role: "PLAYER" },
      },
    }),
    loadMyRosterRows(actor.userId, { leagueTeamIds: [leagueTeamId] }),
  ]);

  const orgId = leagueTeam.team.organization.id;
  const access = buildAccess(actor, orgId, rows, leagueEdition.seasonId);

  return {
    id: leagueTeam.id,
    edition: {
      id: leagueEdition.id,
      series: leagueEdition.series,
      season: { id: leagueEdition.seasonId, name: leagueEdition.seasonName },
      status: leagueEdition.status,
      rosterDeadline: gregorianToJalali(leagueEdition.rosterDeadline),
    },
    team: {
      id: leagueTeam.team.id,
      name: leagueTeam.team.name,
      logoUrl: getPublicFileUrl(leagueTeam.team.logoUrl, process.env.BASE_URL),
      ...(includeDeleted ? { status: leagueTeam.team.status } : {}),
    },
    organization: leagueTeam.team.organization,
    group: leagueTeam.groupTeam?.group ?? null,
    counts: { coaches, players },
    myRoles: rolesForTeam(actor, orgId, rows),
    can: leagueTeamPolicy(leagueEdition, access),
  };
}

export default {
  listPublicLeagueEditions,
  getPublicLeagueEdition,
  listMyLeagueEditions,
  listMyTeams,
  getLeagueTeamDetail,
};
