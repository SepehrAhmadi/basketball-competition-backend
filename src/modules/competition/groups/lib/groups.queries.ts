import prisma from "../../../../config/db.config.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { activeLeagueTeamWhere } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { buildGroupIssues } from "./groups.advisories.ts";
import { effectiveQualifiers } from "./groups.rules.ts";

export const leagueTeamWithTeamInclude = {
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      organization: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.LeagueTeamInclude;

export type LeagueTeamWithTeam = Prisma.LeagueTeamGetPayload<{
  include: typeof leagueTeamWithTeamInclude;
}>;

export const groupWithTeamsInclude = {
  teams: {
    orderBy: { id: "asc" },
    include: { leagueTeam: { include: leagueTeamWithTeamInclude } },
  },
  _count: { select: { games: true } },
} satisfies Prisma.GroupInclude;

export type GroupWithTeams = Prisma.GroupGetPayload<{
  include: typeof groupWithTeamsInclude;
}>;

export function countUnassigned(leagueEditionId: number): Promise<number> {
  return prisma.leagueTeam.count({
    where: { ...activeLeagueTeamWhere(leagueEditionId), groupTeam: null },
  });
}

export async function loadGroupGameCounts(
  leagueEditionId: number,
  groupIds?: number[],
): Promise<Map<number, { gamesCount: number; finishedGamesCount: number }>> {
  const rows = await prisma.game.groupBy({
    by: ["groupId", "status"],
    where: {
      leagueEditionId,
      groupId: groupIds ? { in: groupIds } : { not: null },
      status: { not: "CANCELED" },
    },
    _count: { _all: true },
    orderBy: [{ groupId: "asc" }, { status: "asc" }],
  });
  const map = new Map<number, { gamesCount: number; finishedGamesCount: number }>();
  for (const row of rows) {
    if (row.groupId == null) continue;
    const entry = map.get(row.groupId) ?? { gamesCount: 0, finishedGamesCount: 0 };
    entry.gamesCount += row._count._all;
    if (row.status === "FINISHED") entry.finishedGamesCount += row._count._all;
    map.set(row.groupId, entry);
  }
  return map;
}

/**
 * Counter-only summaries for the given groups: one query, no team rows.
 * Only active (non-deleted) teams are counted Ã¢â‚¬â€ mutations never run on
 * FINISHED leagues, so deleted-team inclusion is not needed here.
 */
export async function loadGroupSummaries(
  leagueEditionId: number,
  groupIds: number[],
  leagueDefault: number | null,
) {
  const groups = await prisma.group.findMany({
    where: { leagueEditionId, id: { in: groupIds } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      qualifiersOverride: true,
      _count: {
        select: { teams: { where: { leagueTeam: activeLeagueTeamWhere() } } },
      },
    },
  });
  return groups.map((g) => {
    const teamsCount = g._count.teams;
    const qualifiers = effectiveQualifiers(g.qualifiersOverride, leagueDefault);
    return {
      id: g.id,
      teamsCount,
      qualifiers,
      issues: buildGroupIssues({ id: g.id, name: g.name, teamsCount, qualifiers }),
    };
  });
}
