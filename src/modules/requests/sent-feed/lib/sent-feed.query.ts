import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { resolveTeamRequestsVisibility } from "../../membership/membership-requests.policy.ts";
import { expireStaleMembershipRequests } from "../../membership/lib/membership-request.lifecycle.ts";
import { expireStaleLeagueRegistrationRequests } from "../../league-registration/lib/league-registration-request.lifecycle.ts";

export interface ResolvedSentFilters {
  scope: "ALL" | "MINE";
  organizationId?: number;
  teamId?: number;
  seasonId?: number;
  role?: "COACH" | "PLAYER";
  status?: "PENDING" | "ACCEPTED" | "APPROVED" | "REJECTED" | "CANCELED" | "EXPIRED";
  fromDate?: Date;
  toDate?: Date;
}

export function mapStatusForMembership(
  status?: ResolvedSentFilters["status"],
): "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELED" | "EXPIRED" | undefined {
  if (!status) return undefined;
  return status === "APPROVED" ? "ACCEPTED" : status;
}

export function mapStatusForLeagueRegistration(
  status?: ResolvedSentFilters["status"],
): "PENDING" | "APPROVED" | "REJECTED" | "CANCELED" | "EXPIRED" | undefined {
  if (!status) return undefined;
  return status === "ACCEPTED" ? "APPROVED" : status;
}

export async function buildLeagueRegistrationPrismaWhere(
  filters: ResolvedSentFilters,
  actor: Actor,
): Promise<Prisma.LeagueRegistrationRequestWhereInput | null> {
  const userId = actor.userId;
  if (userId === null && !actor.isAdmin) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  const where: Prisma.LeagueRegistrationRequestWhereInput = {};

  if (filters.scope === "MINE") {
    where.requestedByUserId = userId!;
    if (filters.organizationId !== undefined) {
      where.organizationId = filters.organizationId;
    }
    if (filters.teamId !== undefined) {
      where.teamId = filters.teamId;
    }
  } else {
    if (filters.teamId !== undefined) {
      const team = await prisma.team.findFirst({
        where: { id: filters.teamId, status: { not: "DELETED" } },
        select: { id: true, organizationId: true },
      });
      if (!team) {
        throw new AppError(404, messages.error.team.notFound);
      }
      if (
        filters.organizationId !== undefined &&
        team.organizationId !== filters.organizationId
      ) {
        return null;
      }
      where.teamId = team.id;
      if (!actor.isAdmin && !actor.managedOrgIds.has(team.organizationId)) {
        where.requestedByUserId = userId!;
      }
    } else if (filters.organizationId !== undefined) {
      if (!actor.isAdmin && !actor.managedOrgIds.has(filters.organizationId)) {
        return null;
      }
      where.organizationId = filters.organizationId;
    } else if (!actor.isAdmin) {
      const managedOrgIds = [...actor.managedOrgIds];
      if (managedOrgIds.length > 0) {
        where.OR = [
          { requestedByUserId: userId! },
          { organizationId: { in: managedOrgIds } },
        ];
      } else {
        where.requestedByUserId = userId!;
      }
    }
  }

  if (filters.seasonId !== undefined) {
    where.leagueEdition = {
      ageCategoryCutoff: { seasonId: filters.seasonId },
    };
  }

  if (filters.fromDate || filters.toDate) {
    where.createdAt = {
      ...(filters.fromDate ? { gte: filters.fromDate } : {}),
      ...(filters.toDate ? { lte: filters.toDate } : {}),
    };
  }

  const mappedStatus = mapStatusForLeagueRegistration(filters.status);
  if (mappedStatus !== undefined) {
    where.status = mappedStatus;
  }

  return where;
}

export async function queryCombinedSentPage(
  filters: ResolvedSentFilters,
  actor: Actor,
  page: number,
  pageSize: number,
): Promise<{
  refs: { itemType: "TEAM_INVITE" | "LEAGUE_REGISTRATION"; id: number }[];
  total: number;
}> {
  const userId = actor.userId;
  if (userId === null && !actor.isAdmin) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  // Validate team/org access consistently with membership-requests.service.ts
  let forcedRole: "COACH" | "PLAYER" | undefined = filters.role;
  let teamOrgId: number | null = null;
  if (filters.scope === "ALL" && filters.teamId !== undefined) {
    const team = await prisma.team.findFirst({
      where: { id: filters.teamId, status: { not: "DELETED" } },
      select: { id: true, organizationId: true },
    });
    if (!team) throw new AppError(404, messages.error.team.notFound);
    teamOrgId = team.organizationId;
    if (
      filters.organizationId !== undefined &&
      team.organizationId !== filters.organizationId
    ) {
      return { refs: [], total: 0 };
    }
    if (filters.seasonId !== undefined) {
      const visibility = resolveTeamRequestsVisibility(actor, {
        organizationId: team.organizationId,
        teamId: team.id,
        seasonId: filters.seasonId,
        role: filters.role,
      });
      if (!visibility.allowed) {
        throw new AppError(403, messages.error.membershipRequest.notAuthorized);
      }
      if (visibility.forcedRole) forcedRole = visibility.forcedRole;
    }
  } else if (
    filters.scope === "ALL" &&
    filters.organizationId !== undefined &&
    !actor.isAdmin &&
    !actor.managedOrgIds.has(filters.organizationId)
  ) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const now = new Date();
  await Promise.all([
    expireStaleMembershipRequests(now),
    expireStaleLeagueRegistrationRequests(now),
  ]);

  const mrParts: Prisma.Sql[] = [Prisma.sql`1 = 1`];
  const lrrParts: Prisma.Sql[] = [Prisma.sql`1 = 1`];
  const managedOrgIds = [...actor.managedOrgIds];

  if (filters.scope === "MINE") {
    mrParts.push(Prisma.sql`mr.requested_by_user_id = ${userId!}`);
    lrrParts.push(Prisma.sql`lrr.requested_by_user_id = ${userId!}`);
    if (filters.organizationId !== undefined) {
      mrParts.push(Prisma.sql`mr.organization_id = ${filters.organizationId}`);
      lrrParts.push(Prisma.sql`lrr.organization_id = ${filters.organizationId}`);
    }
    if (filters.teamId !== undefined) {
      mrParts.push(Prisma.sql`mr.team_id = ${filters.teamId}`);
      lrrParts.push(Prisma.sql`lrr.team_id = ${filters.teamId}`);
    }
  } else {
    if (filters.teamId !== undefined) {
      mrParts.push(Prisma.sql`mr.team_id = ${filters.teamId}`);
      lrrParts.push(Prisma.sql`lrr.team_id = ${filters.teamId}`);
      if (!actor.isAdmin && teamOrgId !== null && !actor.managedOrgIds.has(teamOrgId)) {
        if (filters.seasonId === undefined) {
          mrParts.push(Prisma.sql`mr.requested_by_user_id = ${userId!}`);
        }
        lrrParts.push(Prisma.sql`lrr.requested_by_user_id = ${userId!}`);
      }
    } else if (filters.organizationId !== undefined) {
      mrParts.push(Prisma.sql`mr.organization_id = ${filters.organizationId}`);
      lrrParts.push(Prisma.sql`lrr.organization_id = ${filters.organizationId}`);
    } else if (!actor.isAdmin) {
      if (managedOrgIds.length > 0) {
        mrParts.push(
          Prisma.sql`(mr.requested_by_user_id = ${userId!} OR mr.organization_id IN (${Prisma.join(managedOrgIds)}))`,
        );
        lrrParts.push(
          Prisma.sql`(lrr.requested_by_user_id = ${userId!} OR lrr.organization_id IN (${Prisma.join(managedOrgIds)}))`,
        );
      } else {
        mrParts.push(Prisma.sql`mr.requested_by_user_id = ${userId!}`);
        lrrParts.push(Prisma.sql`lrr.requested_by_user_id = ${userId!}`);
      }
    }
  }

  if (filters.seasonId !== undefined) {
    mrParts.push(Prisma.sql`mr.season_id = ${filters.seasonId}`);
    lrrParts.push(Prisma.sql`acc.season_id = ${filters.seasonId}`);
  }
  if (forcedRole !== undefined) {
    mrParts.push(Prisma.sql`mr.role = ${forcedRole}`);
  }
  if (filters.fromDate) {
    mrParts.push(Prisma.sql`mr.created_at >= ${filters.fromDate}`);
    lrrParts.push(Prisma.sql`lrr.created_at >= ${filters.fromDate}`);
  }
  if (filters.toDate) {
    mrParts.push(Prisma.sql`mr.created_at <= ${filters.toDate}`);
    lrrParts.push(Prisma.sql`lrr.created_at <= ${filters.toDate}`);
  }

  const mrStatus = mapStatusForMembership(filters.status);
  if (mrStatus) mrParts.push(Prisma.sql`mr.status = ${mrStatus}`);
  const lrrStatus = mapStatusForLeagueRegistration(filters.status);
  if (lrrStatus) lrrParts.push(Prisma.sql`lrr.status = ${lrrStatus}`);

  const mrWhere = Prisma.join(mrParts, " AND ");
  const lrrWhere = Prisma.join(lrrParts, " AND ");
  const offset = (page - 1) * pageSize;

  const [countRows, unionRows] = await Promise.all([
    prisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT (
        (SELECT COUNT(*) FROM membership_requests mr WHERE ${mrWhere}) +
        (SELECT COUNT(*) FROM league_registration_requests lrr
          INNER JOIN league_editions le ON le.id = lrr.league_edition_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE ${lrrWhere})
      ) AS total
    `),
    prisma.$queryRaw<
      { itemType: "TEAM_INVITE" | "LEAGUE_REGISTRATION"; id: number }[]
    >(Prisma.sql`
      SELECT itemType, id FROM (
        (SELECT 'TEAM_INVITE' AS itemType, mr.id AS id, mr.created_at AS created_at
         FROM membership_requests mr
         WHERE ${mrWhere})
        UNION ALL
        (SELECT 'LEAGUE_REGISTRATION' AS itemType, lrr.id AS id, lrr.created_at AS created_at
         FROM league_registration_requests lrr
         INNER JOIN league_editions le ON le.id = lrr.league_edition_id
         INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
         WHERE ${lrrWhere})
      ) AS combined
      ORDER BY created_at DESC, id DESC
      LIMIT ${pageSize} OFFSET ${offset}
    `),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  return {
    refs: unionRows.map((r) => ({
      itemType: r.itemType,
      id: Number(r.id),
    })),
    total,
  };
}
