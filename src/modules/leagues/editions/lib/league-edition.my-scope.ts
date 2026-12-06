import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { Actor } from "../../../../authz/actor.ts";

export interface MyEditionsFilter {
  status?: "REGISTRATION" | "ACTIVE" | "FINISHED";
  seriesId?: number;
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

/** Where-clause for editions the caller is part of; INACTIVE is excluded by default. */
export function myEditionsWhere(
  userId: number,
  actor: Actor,
  filter: MyEditionsFilter = {},
): Prisma.LeagueEditionWhereInput {
  return {
    status: filter.status ?? { not: "INACTIVE" },
    series: { status: "ACTIVE" },
    ...(filter.seriesId !== undefined ? { seriesId: filter.seriesId } : {}),
    teams: { some: myLeagueTeamConditions(userId, actor) },
  };
}