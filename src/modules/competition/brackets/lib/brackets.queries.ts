import prisma from "../../../../config/db.config.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { GroupRoundType } from "../../../../prisma/generated/prisma/enums.ts";
import { activeLeagueTeamWhere } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { buildGroupsStandings } from "../../standings/lib/standings.build.ts";
import { isGroupComplete } from "../../standings/lib/standings.rules.ts";
import { effectiveQualifiers } from "../../groups/lib/groups.rules.ts";
import { computeBracketSeeds, type ComputedSeed } from "./brackets.rules.ts";

export const bracketTeamInclude = {
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      organization: { select: { id: true, name: true } },
    },
  },
  groupTeam: { select: { groupId: true } },
} satisfies Prisma.LeagueTeamInclude;

export type BracketTeamRow = Prisma.LeagueTeamGetPayload<{
  include: typeof bracketTeamInclude;
}>;

export const bracketInclude = {
  rounds: {
    orderBy: { roundNumber: "asc" },
  },
  series: {
    orderBy: [{ roundNumber: "asc" }, { slot: "asc" }],
    include: {
      round: { select: { bestOf: true } },
      teamA: { include: bracketTeamInclude },
      teamB: { include: bracketTeamInclude },
      games: {
        orderBy: [{ gameNumberInSeries: "asc" }, { id: "asc" }],
        select: {
          id: true,
          status: true,
          homeLeagueTeamId: true,
          awayLeagueTeamId: true,
          homeScore: true,
          awayScore: true,
          gameNumberInSeries: true,
        },
      },
    },
  },
} satisfies Prisma.BracketInclude;

export type BracketRow = Prisma.BracketGetPayload<{
  include: typeof bracketInclude;
}>;

export type BracketSeriesRow = BracketRow["series"][number];

export interface GroupedCandidateData {
  groupsReady: boolean;
  groupIds: number[];
  seeds: (ComputedSeed & {
    team: { id: number; name: string; logoUrl: string | null };
    organization: { id: number; name: string } | null;
  })[];
}

export async function loadGroupedBracketSeedData(
  edition: {
    id: number;
    winPoints: number;
    lossPoints: number;
    groupRoundType: GroupRoundType | null;
    defaultQualifiersPerGroup: number | null;
  },
  client: typeof prisma | TransactionClient = prisma,
): Promise<GroupedCandidateData> {
  const [groups, openGroupGames] = await Promise.all([
    client.group.findMany({
      where: { leagueEditionId: edition.id },
      orderBy: { id: "asc" },
      include: {
        teams: {
          orderBy: { id: "asc" },
          include: { leagueTeam: { include: bracketTeamInclude } },
        },
      },
    }),
    client.game.count({
      where: {
        leagueEditionId: edition.id,
        groupId: { not: null },
        status: { in: ["SCHEDULED", "LIVE"] },
      },
    }),
  ]);

  if (groups.length === 0) {
    return { groupsReady: false, groupIds: [], seeds: [] };
  }

  const teamInfoById = new Map<number, BracketTeamRow>();
  const preparedGroups = groups.map((g) => {
    const activeTeams = g.teams
      .map((t) => t.leagueTeam)
      .filter((lt) => lt.status === "ACTIVE" && lt.team.status !== "DELETED");
    for (const lt of activeTeams) {
      teamInfoById.set(lt.id, lt);
    }
    const qualifiers = effectiveQualifiers(
      g.qualifiersOverride,
      edition.defaultQualifiersPerGroup,
    );
    return {
      id: g.id,
      name: g.name,
      qualifiers,
      teams: activeTeams.map((lt) => ({ leagueTeamId: lt.id })),
    };
  });

  const standingsByGroup = await buildGroupsStandings({
    edition: {
      id: edition.id,
      winPoints: edition.winPoints,
      lossPoints: edition.lossPoints,
      groupRoundType: edition.groupRoundType,
    },
    groups: preparedGroups,
    client,
  });

  let allGroupsComplete = openGroupGames === 0;
  const qualifierSources = [];

  for (const g of preparedGroups) {
    const entry = standingsByGroup.get(g.id);
    const rows = entry?.standings ?? [];
    const gamesCounted = rows.reduce((sum, r) => sum + r.played, 0) / 2;
    const groupComplete =
      g.qualifiers !== null &&
      g.qualifiers > 0 &&
      isGroupComplete(g.teams.length, edition.groupRoundType, gamesCounted);
    if (!groupComplete) {
      allGroupsComplete = false;
    }
    qualifierSources.push({
      groupId: g.id,
      groupName: g.name,
      qualifiers: g.qualifiers ?? 0,
      rows,
    });
  }

  const computedSeeds = computeBracketSeeds(qualifierSources);
  const seeds = computedSeeds.map((seed) => {
    const row = teamInfoById.get(seed.leagueTeamId)!;
    return {
      ...seed,
      team: {
        id: row.team.id,
        name: row.team.name,
        logoUrl: row.team.logoUrl,
      },
      organization: row.team.organization,
    };
  });

  return {
    groupsReady: allGroupsComplete,
    groupIds: groups.map((g) => g.id),
    seeds,
  };
}

export async function loadActiveEditionTeams(
  leagueEditionId: number,
  client: typeof prisma | TransactionClient = prisma,
) {
  return client.leagueTeam.findMany({
    where: activeLeagueTeamWhere(leagueEditionId),
    orderBy: { id: "asc" },
    include: bracketTeamInclude,
  });
}
