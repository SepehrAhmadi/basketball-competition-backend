import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { Actor } from "../../../../authz/actor.ts";

export interface MyEditionsFilter {
  status?: "PENDING_APPROVAL" | "REGISTRATION" | "ACTIVE" | "FINISHED";
  seriesId?: number;
  seasonId?: number;
  ageCategoryId?: number;
  search?: string;
}

/**
 * A league team is "mine" when the caller manages its organization or holds an
 * ACTIVE roster row in it. Deleted teams and deleted roster rows never count.
 */
export function myLeagueTeamConditions(
  userId: number,
  actor: Actor,
): Prisma.LeagueTeamWhereInput {
  const branches: Prisma.LeagueTeamWhereInput[] = [];
  if (actor.managedOrgIds.size > 0) {
    branches.push({
      team: { organizationId: { in: [...actor.managedOrgIds] } },
    });
  }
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

/**
 * Pending registration requests belonging to organizations managed by the caller.
 * Only used for discovery/display in "My Leagues"; grants NO roster or team access.
 */
export function myPendingRegistrationConditions(
  actor: Actor,
): Prisma.LeagueRegistrationRequestWhereInput {
  if (actor.managedOrgIds.size === 0) {
    return { id: -1 };
  }
  return {
    status: "PENDING",
    organizationId: { in: [...actor.managedOrgIds] },
    team: { status: { not: "DELETED" } },
  };
}

/** Where-clause for editions the caller is part of or has a pending registration request in; INACTIVE is excluded by default. */
export function myEditionsWhere(
  userId: number,
  actor: Actor,
  filter: MyEditionsFilter = {},
): Prisma.LeagueEditionWhereInput {
  const seriesWhere: Prisma.LeagueSeriesWhereInput = { status: "ACTIVE" };
  if (filter.search) {
    seriesWhere.name = { contains: filter.search };
  }

  const cutoffFilter: Prisma.AgeCategoryCutoffWhereInput = {};
  if (filter.seasonId !== undefined) cutoffFilter.seasonId = filter.seasonId;
  if (filter.ageCategoryId !== undefined)
    cutoffFilter.ageCategoryId = filter.ageCategoryId;

  const baseFilter: Prisma.LeagueEditionWhereInput = {
    series: seriesWhere,
    ...(filter.seriesId !== undefined ? { seriesId: filter.seriesId } : {}),
    ...(Object.keys(cutoffFilter).length > 0
      ? { ageCategoryCutoff: cutoffFilter }
      : {}),
  };

  if (filter.status === "PENDING_APPROVAL") {
    return {
      ...baseFilter,
      status: "REGISTRATION",
      registrationRequests: { some: myPendingRegistrationConditions(actor) },
    };
  }

  const participationOr: Prisma.LeagueEditionWhereInput[] = [
    { teams: { some: myLeagueTeamConditions(userId, actor) } },
  ];
  if (actor.managedOrgIds.size > 0) {
    participationOr.push({
      registrationRequests: { some: myPendingRegistrationConditions(actor) },
    });
  }

  return {
    ...baseFilter,
    status: filter.status ?? { not: "INACTIVE" },
    OR: participationOr,
  };
}
