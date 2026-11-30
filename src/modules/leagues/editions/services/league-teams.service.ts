import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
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
import { addHeadCoachToLeagueRoster } from "../lib/league-edition.head-coach-sync.ts";
import {
  evaluateRegister,
  evaluateUnregister,
  leagueTeamPolicy,
  throwDenial,
} from "../league-editions.policy.ts";
import { buildDenialLock } from "../lib/league-edition.advisories.ts";
import { competitionTransaction } from "../../../competition/lib/competition.tx.ts";
import { lockLeagueTeams } from "../../../competition/lib/competition.locks.ts";

/** Registration (and unregistration) is for admins and organization managers only. */
function assertCanRegister(
  actor: Actor,
  leagueEdition: LeagueEditionContext,
  organizationId: number,
) {
  const result = evaluateRegister(actor, leagueEdition, organizationId);
  if (!result.allowed) throwDenial(result.reason);
}


interface LeagueTeamsQuery {
  page: number;
  pageSize: number;
  search?: string;
}

async function listLeagueTeams(
  leagueEditionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
  options: { admin: boolean } = { admin: false },
) {
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor);
  const where = visibleLeagueTeamWhere(leagueEditionId, leagueEdition.status, query.search?.trim() || undefined);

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

  if (options.admin) {
    const idsWithGames = await loadLeagueTeamIdsWithGames(items.map((i) => i.id));
    const registerDecision = evaluateRegister(actor, leagueEdition, 0);
    const registerLock = buildDenialLock(
      registerDecision.allowed ? null : registerDecision.reason,
    );
    return {
      items: items.map((row) => {
        const decision = evaluateUnregister(
          actor,
          leagueEdition,
          row.team.organization.id,
          { hasGames: idsWithGames.has(row.id) },
        );
        return {
          ...toLeagueTeamListItem(row),
          ...(leagueEdition.status === "FINISHED"
            ? { teamStatus: row.team.status }
            : {}),
          unregisterLock: buildDenialLock(decision.allowed ? null : decision.reason),
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
      registerLock,
    };
  }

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

async function loadLeagueTeamIdsWithGames(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.leagueTeam.findMany({
    where: {
      id: { in: ids },
      OR: [{ homeGames: { some: {} } }, { awayGames: { some: {} } }],
    },
    select: { id: true },
  });
  return new Set(rows.map((row) => row.id));
}

interface EligibleTeamsQuery extends LeagueTeamsQuery {
  organizationId?: number;
}

async function listEligibleTeams(
  leagueEditionId: number,
  query: EligibleTeamsQuery,
  actor: Actor,
) {
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor);
  const search = query.search?.trim();
  const where: Prisma.TeamWhereInput = {
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
    members: {
      some: {
        seasonId: leagueEdition.seasonId,
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
    },
  };
  if (!actor.isAdmin) {
    if (actor.managedOrgIds.size === 0)
      return { items: [], total: 0, page: query.page, pageSize: query.pageSize };
    where.organizationId = { in: [...actor.managedOrgIds] };
  } else if (query.organizationId) {
    where.organizationId = query.organizationId;
  }
  if (search) where.name = { contains: search };

  const [teams, total, registered] = await prisma.$transaction([
    prisma.team.findMany({
      where,
      orderBy: [{ id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        organization: { select: { id: true, name: true } },
        _count: {
          select: {
            members: {
              where: {
                seasonId: leagueEdition.seasonId,
                status: "ACTIVE",
                user: { status: "ACTIVE" },
              },
            },
          },
        },
      },
    }),
    prisma.team.count({ where }),
    prisma.leagueTeam.findMany({
      where: { leagueEditionId, status: "ACTIVE" },
      select: { teamId: true },
    }),
  ]);
  const registeredIds = new Set(registered.map((r) => r.teamId));

  return {
    items: teams.map((t) => ({
      team: {
        id: t.id,
        name: t.name,
        logoUrl: getPublicFileUrl(t.logoUrl, process.env.BASE_URL),
      },
      organization: t.organization,
      activeRosterCount: t._count.members,
      alreadyRegistered: registeredIds.has(t.id),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function registerTeam(
  leagueEditionId: number,
  teamId: number,
  actor: Actor,
  options: { admin: boolean } = { admin: false },
) {
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { organization: { select: { id: true, status: true } } },
  });
  if (!team || team.status === "DELETED")
    throw new AppError(404, messages.error.team.notFound);

  assertCanRegister(actor, leagueEdition, team.organizationId);

  if (team.status !== "ACTIVE" || team.organization.status !== "ACTIVE")
    throw new AppError(400, messages.error.leagueTeam.teamNotActive);

  const seasonRoster = await prisma.teamSeasonMember.count({
    where: {
      teamId,
      seasonId: leagueEdition.seasonId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
  });
  if (seasonRoster === 0)
    throw new AppError(400, messages.error.leagueTeam.noSeasonRoster);

  const existing = await prisma.leagueTeam.findUnique({
    where: { leagueEditionId_teamId: { leagueEditionId, teamId } },
  });
  if (existing?.status === "ACTIVE")
    throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);

  try {
    const row = await prisma.$transaction(async (tx) => {
      const leagueTeamId = existing
        ? (
            await tx.leagueTeam.update({
              where: { id: existing.id },
              data: { status: "ACTIVE" },
            })
          ).id
        : (
            await tx.leagueTeam.create({
              data: { leagueEditionId, teamId, status: "ACTIVE" },
            })
          ).id;
      await addHeadCoachToLeagueRoster(tx, {
        leagueTeamId,
        teamId,
        seasonId: leagueEdition.seasonId,
      });
      return tx.leagueTeam.findUniqueOrThrow({
        where: { id: leagueTeamId },
        include: leagueTeamListInclude,
      });
    });
    // The caller passed assertCanRegister, so they are an admin or a manager.
    const access: LeagueTeamAccess = {
      rosterRole: actor.isAdmin ? "ADMIN" : "MANAGER",
      ownTeamSeasonMemberId: null,
    };
    if (options.admin) {
      const decision = evaluateUnregister(actor, leagueEdition, team.organizationId, {
        hasGames: false,
      });
      return {
        ...toLeagueTeamListItem(row),
        unregisterLock: buildDenialLock(decision.allowed ? null : decision.reason),
      };
    }
    return toLeagueTeamListItem(row, leagueTeamPolicy(leagueEdition, access));
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);
    throw err;
  }
}

async function unregisterTeam(
  leagueEditionId: number,
  leagueTeamId: number,
  actor: Actor,
) {
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor);
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  await competitionTransaction(async (tx) => {
    await lockLeagueTeams(tx, [leagueTeamId]);

    const freshEdition = await tx.leagueEdition.findUnique({
      where: { id: leagueEditionId },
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
