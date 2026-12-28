import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";
import {
  editionSummarySelect,
  leagueEditionInclude,
  toEditionSummary,
  toLeagueEditionResponse,
} from "../lib/league-edition.mapper.ts";
import {
  buildAccess,
  groupRowsByTeam,
  loadLeagueEditionContext,
  loadMyRosterRows,
  rolesForTeam,
} from "../lib/league-edition.access.ts";
import {
  myEditionsWhere,
  myLeagueTeamConditions,
} from "../lib/league-edition.my-scope.ts";
import { aggregateMyEditions } from "../lib/league-edition.my-aggregate.ts";
import {
  evaluateEditionRegisterDecision,
  leagueEditionPolicy,
  leagueTeamPolicy,
} from "../league-editions.policy.ts";
import { buildDenialLock } from "../lib/league-edition.advisories.ts";
import { isEditionPubliclyVisible, publicEditionWhere } from "../lib/league-edition.visibility.ts";
import { expireStaleLeagueRegistrationRequests } from "../../../requests/league-registration/lib/league-registration-request.lifecycle.ts";

export interface PublicLeagueEditionListQuery {
  page: number;
  pageSize: number;
  status?: "REGISTRATION" | "ACTIVE" | "FINISHED";
  openRegistration?: boolean;
  organizerId?: number;
  province?: string;
  city?: string;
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
  const filters: Prisma.LeagueEditionWhereInput[] = [publicEditionWhere(actor)];
  if (query.status) filters.push({ status: query.status });
  if (query.openRegistration) {
    filters.push({
      status: "REGISTRATION",
      OR: [
        { rosterDeadline: null },
        { rosterDeadline: { gte: tehranDayStart() } },
      ],
    });
  }
  if (query.organizerId) filters.push({ organizerId: query.organizerId });
  if (query.province || query.city) {
    filters.push({
      organizer: {
        status: "ACTIVE",
        ...(query.province ? { province: query.province } : {}),
        ...(query.city ? { city: query.city } : {}),
      },
    });
  }
  if (query.seriesId) filters.push({ seriesId: query.seriesId });
  if (query.seasonId || query.ageCategoryId) {
    filters.push({
      ageCategoryCutoff: {
        ...(query.seasonId ? { seasonId: query.seasonId } : {}),
        ...(query.ageCategoryId ? { ageCategoryId: query.ageCategoryId } : {}),
      },
    });
  }
  const search = query.search?.trim();
  if (search) filters.push({ series: { name: { contains: search } } });
  const where: Prisma.LeagueEditionWhereInput = { AND: filters };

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
    items: items.map((row) => {
      const state = {
        status: row.status,
        rosterDeadline: row.rosterDeadline,
        maxTeams: row.maxTeams,
        activeTeamsCount: row._count.teams,
      };
      const decision = evaluateEditionRegisterDecision(actor, state);
      return {
        ...toLeagueEditionResponse(row),
        can: leagueEditionPolicy(actor, state),
        registerLock:
          actor.userId !== null && (actor.isAdmin || actor.managedOrgIds.size > 0)
            ? buildDenialLock(decision.allowed ? null : decision.reason)
            : null,
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getPublicLeagueEdition(editionId: number, actor: Actor) {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    include: {
      ...leagueEditionInclude,
      series: { select: { id: true, name: true, logoUrl: true, status: true } },
    },
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (!isEditionPubliclyVisible(leagueEdition, actor))
    throw new AppError(404, messages.error.leagueEdition.notFound);
  const state = {
    status: leagueEdition.status,
    rosterDeadline: leagueEdition.rosterDeadline,
    maxTeams: leagueEdition.maxTeams,
    activeTeamsCount: leagueEdition._count.teams,
  };
  const decision = evaluateEditionRegisterDecision(actor, state);
  return {
    ...toLeagueEditionResponse(leagueEdition),
    can: leagueEditionPolicy(actor, state),
    registerLock:
      actor.userId !== null && (actor.isAdmin || actor.managedOrgIds.size > 0)
        ? buildDenialLock(decision.allowed ? null : decision.reason)
        : null,
  };
}

export interface MyLeagueEditionsQuery {
  page: number;
  pageSize: number;
  status?: "PENDING_APPROVAL" | "REGISTRATION" | "ACTIVE" | "FINISHED";
  seriesId?: number;
}

async function listMyLeagueEditions(
  userId: number,
  query: MyLeagueEditionsQuery,
  actor: Actor,
) {
  const where = myEditionsWhere(userId, actor, {
    status: query.status,
    seriesId: query.seriesId,
  });

  const [editions, total] = await prisma.$transaction([
    prisma.leagueEdition.findMany({
      where,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: editionSummarySelect,
    }),
    prisma.leagueEdition.count({ where }),
  ]);

  const aggregates = await aggregateMyEditions(
    editions.map((edition) => edition.id),
    userId,
    actor,
  );

  return {
    items: editions.map((leagueEdition) => {
      const aggregate = aggregates.get(leagueEdition.id);
      return {
        edition: toEditionSummary(leagueEdition),
        myRoles: aggregate?.roles ?? [],
        myTeamsCount: aggregate?.teamsCount ?? 0,
        pendingRequestsCount: aggregate?.pendingRequestsCount ?? 0,
        hasPendingRegistration: aggregate?.hasPendingRegistration ?? false,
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

  if (actor.managedOrgIds.size > 0) {
    await expireStaleLeagueRegistrationRequests(new Date(), {
      leagueEditionId: editionId,
      organizationId: { in: [...actor.managedOrgIds] },
    });
  }

  const [leagueTeams, pendingRequestRows] = await Promise.all([
    prisma.leagueTeam.findMany({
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
    }),
    actor.managedOrgIds.size > 0
      ? prisma.leagueRegistrationRequest.findMany({
          where: {
            leagueEditionId: editionId,
            status: "PENDING",
            organizationId: { in: [...actor.managedOrgIds] },
            team: { status: { not: "DELETED" } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          include: {
            team: { select: { id: true, name: true, logoUrl: true } },
            organization: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const rows = await loadMyRosterRows(userId, {
    leagueTeamIds: leagueTeams.map((lt) => lt.id),
  });
  const byTeam = groupRowsByTeam(rows);

  const items = leagueTeams.map((lt) => {
    const rowsForTeam = byTeam.get(lt.id) ?? [];
    const orgId = lt.team.organization.id;
    const access = buildAccess(actor, orgId, rowsForTeam);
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

  const pendingRequests = pendingRequestRows.map((req) => ({
    id: req.id,
    direction: req.direction,
    status: req.status,
    note: req.note,
    createdAt: req.createdAt.toISOString(),
    team: {
      id: req.team.id,
      name: req.team.name,
      logoUrl: getPublicFileUrl(req.team.logoUrl, process.env.BASE_URL),
    },
    organization: req.organization,
    can: {
      accept: req.direction === "ORGANIZER_INVITE",
      reject: req.direction === "ORGANIZER_INVITE",
      cancel: req.direction === "CLUB_REQUEST",
    },
  }));

  return {
    edition: leagueEdition.summary,
    items,
    pendingRequests,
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
        role: "COACH",
      },
    }),
    prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        role: "PLAYER",
      },
    }),
    loadMyRosterRows(actor.userId, { leagueTeamIds: [leagueTeamId] }),
  ]);

  const orgId = leagueTeam.team.organization.id;
  const access = buildAccess(actor, orgId, rows);

  return {
    id: leagueTeam.id,
    edition: leagueEdition.summary,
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
