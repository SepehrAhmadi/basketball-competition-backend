import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { makeAdvisory } from "../../../../shared/advisory.ts";
import {
  leagueTeamListInclude,
  toLeagueTeamListItem,
  visibleLeagueTeamWhere,
} from "../lib/league-edition.mapper.ts";
import {
  loadLeagueEditionContext,
  loadLeagueTeam,
  resolveAccessMap,
} from "../lib/league-edition.access.ts";
import type {
  LeagueEditionContext,
  LeagueTeamAccess,
} from "../lib/league-edition.types.ts";
import { createOrReactivateLeagueTeamInTx } from "../lib/league-team.writes.ts";
import {
  evaluateRegister,
  evaluateUnregister,
  leagueTeamPolicy,
  throwDenial,
} from "../league-editions.policy.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
import {
  lockLeagueEdition,
  lockLeagueTeams,
} from "../lib/league-edition.locks.ts";
import { paginateSelectedFirst } from "../lib/league-edition.candidates.ts";
import { expireStaleLeagueRegistrationRequests } from "../../../requests/league-registration/lib/league-registration-request.lifecycle.ts";

/** Registration (and unregistration) is for admins and organization managers only. */
function assertCanRegister(
  actor: Actor,
  leagueEdition: LeagueEditionContext,
  organizationId: number,
) {
  const result = evaluateRegister(actor, leagueEdition, organizationId);
  if (!result.allowed) throwDenial(result.reason);
}


export interface LeagueTeamsQuery {
  page: number;
  pageSize: number;
  search?: string;
}

export async function fetchLeagueTeamsPage(
  leagueEditionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const where = visibleLeagueTeamWhere(
    leagueEditionId,
    leagueEdition.status,
    query.search,
  );

  const [items, total] = await prisma.$transaction([
    prisma.leagueTeam.findMany({
      where,
      orderBy: [{ id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueTeamListInclude,
    }),
    prisma.leagueTeam.count({ where }),
  ]);

  return { leagueEdition, items, total };
}

async function listLeagueTeams(
  leagueEditionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
) {
  const { leagueEdition, items, total } = await fetchLeagueTeamsPage(
    leagueEditionId,
    query,
    actor,
  );

  const accessMap = await resolveAccessMap(
    actor,
    leagueEdition,
    items.map((i) => ({ id: i.id, organizationId: i.team.organization.id })),
  );

  return {
    items: items.map((row) => ({
      ...toLeagueTeamListItem(
        row,
        leagueTeamPolicy(leagueEdition, accessMap.get(row.id)!),
      ),
      ...(leagueEdition.status === "FINISHED"
        ? { teamStatus: row.team.status }
        : {}),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export interface EligibleTeamsQuery extends LeagueTeamsQuery {
  organizationId?: number;
  sameAgeCategoryOnly?: boolean;
}

async function listEligibleTeams(
  leagueEditionId: number,
  query: EligibleTeamsQuery,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
) {
  await expireStaleLeagueRegistrationRequests(new Date(), {
    leagueEditionId,
    ...(options?.organizerId !== undefined
      ? { leagueEdition: { organizerId: options.organizerId } }
      : {}),
  });
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const search = query.search;
  const baseWhere: Prisma.TeamWhereInput = {
    status: "ACTIVE",
    organization: {
      status: "ACTIVE",
      ...(actor.isAdmin
        ? { managers: { some: { user: { status: "ACTIVE" } } } }
        : {}),
    },
    members: {
      some: {
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
    },
  };
  let callerManagedOrgIds = new Set<number>();
  if (!actor.isAdmin) {
    if (actor.managedOrgIds.size === 0)
      return { items: [], total: 0, page: query.page, pageSize: query.pageSize };
    baseWhere.organizationId = { in: [...actor.managedOrgIds] };
  } else {
    if (query.organizationId) {
      baseWhere.organizationId = query.organizationId;
    }
    if (actor.userId !== null) {
      const managedRows = await prisma.organizationManager.findMany({
        where: { userId: actor.userId },
        select: { organizationId: true },
      });
      callerManagedOrgIds = new Set(managedRows.map((r) => r.organizationId));
    }
  }
  if (search) baseWhere.name = { contains: search };

  const teamInclude = {
    organization: { select: { id: true, name: true } },
    ageCategory: { select: { id: true, name: true } },
    _count: {
      select: {
        members: {
          where: {
            status: "ACTIVE",
            user: { status: "ACTIVE" },
          },
        },
      },
    },
  } satisfies Prisma.TeamInclude;

  const matchingWhere: Prisma.TeamWhereInput = {
    AND: [baseWhere, { ageCategoryId: leagueEdition.ageCategoryId }],
  };

  let teams;
  let total: number;
  let registered: { teamId: number }[];

  if (query.sameAgeCategoryOnly) {
    [teams, total, registered] = await prisma.$transaction([
      prisma.team.findMany({
        where: matchingWhere,
        orderBy: [{ id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: teamInclude,
      }),
      prisma.team.count({ where: matchingWhere }),
      prisma.leagueTeam.findMany({
        where: { leagueEditionId, status: "ACTIVE" },
        select: { teamId: true },
      }),
    ]);
  } else {
    const otherWhere: Prisma.TeamWhereInput = {
      AND: [
        baseWhere,
        {
          OR: [
            { ageCategoryId: null },
            { ageCategoryId: { not: leagueEdition.ageCategoryId } },
          ],
        },
      ],
    };
    const skip = (query.page - 1) * query.pageSize;
    const take = query.pageSize;
    const [matchingTotal, otherTotal, regRows] = await prisma.$transaction([
      prisma.team.count({ where: matchingWhere }),
      prisma.team.count({ where: otherWhere }),
      prisma.leagueTeam.findMany({
        where: { leagueEditionId, status: "ACTIVE" },
        select: { teamId: true },
      }),
    ]);
    registered = regRows;
    total = matchingTotal + otherTotal;
    const { aSkip, aTake, bSkip, bTake } = paginateSelectedFirst(
      skip,
      take,
      matchingTotal,
    );
    const [matchingTeams, otherTeams] = await Promise.all([
      aTake > 0
        ? prisma.team.findMany({
            where: matchingWhere,
            orderBy: [{ id: "asc" }],
            skip: aSkip,
            take: aTake,
            include: teamInclude,
          })
        : Promise.resolve([]),
      bTake > 0
        ? prisma.team.findMany({
            where: otherWhere,
            orderBy: [{ id: "asc" }],
            skip: bSkip,
            take: bTake,
            include: teamInclude,
          })
        : Promise.resolve([]),
    ]);
    teams = [...matchingTeams, ...otherTeams];
  }

  const registeredIds = new Set(registered.map((r) => r.teamId));
  const teamIds = teams.map((t) => t.id);
  const pendingRows =
    teamIds.length > 0
      ? await prisma.leagueRegistrationRequest.findMany({
          where: {
            leagueEditionId,
            teamId: { in: teamIds },
            status: "PENDING",
          },
          select: { id: true, teamId: true, direction: true },
        })
      : [];
  const pendingByTeamId = new Map(
    pendingRows.map((p) => [p.teamId, { id: p.id, direction: p.direction }]),
  );

  return {
    items: teams.map((t) => {
      const alreadyRegistered = registeredIds.has(t.id);
      const pending = pendingByTeamId.get(t.id) ?? null;
      const matchesAgeCategory = t.ageCategoryId === leagueEdition.ageCategoryId;
      const issues =
        t.ageCategoryId !== null && !matchesAgeCategory
          ? [
              makeAdvisory(
                "AGE_CATEGORY_MISMATCH",
                "WARNING",
                messages.advisory.leagueRegistrationRequest.ageCategoryMismatch,
                {
                  teamCategory: t.ageCategory?.name ?? "نامشخص",
                  editionCategory: leagueEdition.summary.ageCategory.name,
                },
              ),
            ]
          : [];
      return {
        team: {
          id: t.id,
          name: t.name,
          logoUrl: getPublicFileUrl(t.logoUrl, process.env.BASE_URL),
          ageCategory: t.ageCategory,
        },
        organization: t.organization,
        activeRosterCount: t._count.members,
        alreadyRegistered,
        registrationStatus: alreadyRegistered
          ? ("REGISTERED" as const)
          : pending !== null
            ? ("PENDING" as const)
            : ("AVAILABLE" as const),
        pendingRequestId: pending?.id ?? null,
        pendingDirection: pending?.direction ?? null,
        ...(actor.isAdmin
          ? { isManagedByCaller: callerManagedOrgIds.has(t.organizationId) }
          : {}),
        matchesAgeCategory,
        issues,
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function createOrReactivateLeagueTeam(
  leagueEditionId: number,
  teamId: number,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { organization: { select: { id: true, status: true } } },
  });
  if (!team || team.status === "DELETED")
    throw new AppError(404, messages.error.team.notFound);

  assertCanRegister(actor, leagueEdition, team.organizationId);

  if (!actor.isAdmin && leagueEdition.registrationMode === "APPROVAL_REQUIRED") {
    throw new AppError(
      409,
      messages.error.leagueEdition.registrationApprovalRequired,
    );
  }

  if (team.status !== "ACTIVE" || team.organization.status !== "ACTIVE")
    throw new AppError(400, messages.error.leagueTeam.teamNotActive);

  const teamRosterCount = await prisma.teamMember.count({
    where: {
      teamId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
  });
  if (teamRosterCount === 0)
    throw new AppError(400, messages.error.leagueTeam.noSeasonRoster);

  try {
    const { freshContext, row } = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueEdition(tx, leagueEditionId);

      const [freshEdition, activeTeamsCount] = await Promise.all([
          tx.leagueEdition.findFirst({
            where: {
              id: leagueEditionId,
              ...(options?.organizerId !== undefined
                ? { organizerId: options.organizerId }
                : {}),
            },
            select: {
              id: true,
              status: true,
              rosterDeadline: true,
              maxTeams: true,
              registrationMode: true,
            },
          }),
        tx.leagueTeam.count({
          where: {
            leagueEditionId,
            status: "ACTIVE",
            team: { status: { not: "DELETED" } },
          },
        }),
      ]);
      if (!freshEdition) {
        throw new AppError(404, messages.error.leagueEdition.notFound);
      }

      if (!actor.isAdmin && freshEdition.registrationMode === "APPROVAL_REQUIRED") {
        throw new AppError(
          409,
          messages.error.leagueEdition.registrationApprovalRequired,
        );
      }

      const freshCtx: LeagueEditionContext = {
        ...leagueEdition,
        status: freshEdition.status,
        rosterDeadline: freshEdition.rosterDeadline,
        maxTeams: freshEdition.maxTeams,
        registrationMode: freshEdition.registrationMode,
        activeTeamsCount,
      };
      assertCanRegister(actor, freshCtx, team.organizationId);

      const createdRow = await createOrReactivateLeagueTeamInTx(tx, {
        leagueEditionId,
        teamId,
      });

      await tx.leagueRegistrationRequest.updateMany({
        where: {
          leagueEditionId,
          teamId,
          status: "PENDING",
        },
        data: {
          status: "APPROVED",
          pendingKey: null,
          reviewedByUserId: actor.userId,
          reviewedAt: new Date(),
          resultingLeagueTeamId: createdRow.id,
        },
      });

      return { freshContext: freshCtx, row: createdRow };
    });
    return { leagueEdition: freshContext, team, row };
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);
    throw err;
  }
}

async function registerTeam(
  leagueEditionId: number,
  teamId: number,
  actor: Actor,
) {
  const { leagueEdition, row } = await createOrReactivateLeagueTeam(
    leagueEditionId,
    teamId,
    actor,
  );
  // The caller passed assertCanRegister, so they are an admin or a manager.
  const access: LeagueTeamAccess = {
    rosterRole: actor.isAdmin ? "ADMIN" : "MANAGER",
    ownTeamMemberId: null,
  };
  return toLeagueTeamListItem(row, leagueTeamPolicy(leagueEdition, access));
}

async function unregisterTeam(
  leagueEditionId: number,
  leagueTeamId: number,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  await runReadCommittedTransaction(async (tx) => {
    await lockLeagueTeams(tx, [leagueTeamId], leagueEditionId);

    const freshEdition = await tx.leagueEdition.findFirst({
      where: {
        id: leagueEditionId,
        ...(options?.organizerId !== undefined
          ? { organizerId: options.organizerId }
          : {}),
      },
      select: { id: true, status: true, rosterDeadline: true },
    });
    if (!freshEdition)
      throw new AppError(404, messages.error.leagueEdition.notFound);

    const freshLeagueTeam = await tx.leagueTeam.findFirst({
      where: { id: leagueTeamId, leagueEditionId, status: "ACTIVE" },
      include: { team: { select: { organizationId: true } } },
    });
    if (!freshLeagueTeam)
      throw new AppError(404, messages.error.leagueTeam.notFound);

    const gameCount = await tx.game.count({
      where: {
        OR: [
          { homeLeagueTeamId: leagueTeamId },
          { awayLeagueTeamId: leagueTeamId },
        ],
      },
    });

    const result = evaluateUnregister(
      actor,
      freshEdition,
      freshLeagueTeam.team.organizationId,
      { hasGames: gameCount > 0 },
    );
    if (!result.allowed) throwDenial(result.reason);

    await tx.leagueTeam.update({
      where: { id: leagueTeamId },
      data: { status: "DELETED" },
    });
    await tx.leagueTeamMember.updateMany({
      where: { leagueTeamId, status: "ACTIVE" },
      data: { status: "DELETED" },
    });
    await tx.groupTeam.deleteMany({ where: { leagueTeamId } });
  });
}

export default {
  listLeagueTeams,
  listEligibleTeams,
  registerTeam,
  unregisterTeam,
};
