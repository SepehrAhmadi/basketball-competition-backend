import prisma from "../../../config/db.config.ts";
import type { Actor } from "../../../authz/actor.ts";
import { isGroupedFormat } from "../format/lib/format.rules.ts";
import { isLeagueFinished } from "../../leagues/editions/lib/league-edition.rules.ts";
import { effectiveQualifiers } from "./lib/groups.rules.ts";
import { loadGroupsEdition } from "./lib/groups.access.ts";
import { groupWithTeamsInclude } from "./lib/groups.queries.ts";
import { toGroupTeamItem } from "./lib/groups.mapper.ts";
import { buildGroupsStandings } from "../standings/lib/standings.build.ts";

async function listPublicGroups(leagueEditionId: number, actor: Actor) {
  const league = await loadGroupsEdition(leagueEditionId, { hideInactiveFrom: actor });
  if (!isGroupedFormat(league.format)) {
    return { format: league.format, groups: [] };
  }
  const includeDeleted = isLeagueFinished(league.status);
  const groups = await prisma.group.findMany({
    where: { leagueEditionId },
    orderBy: { id: "asc" },
    include: groupWithTeamsInclude,
  });
  const prepared = groups.map((g) => ({
    id: g.id,
    name: g.name,
    qualifiers: effectiveQualifiers(
      g.qualifiersOverride,
      league.defaultQualifiersPerGroup,
    ),
    teams: g.teams
      .map((t) => t.leagueTeam)
      .filter((lt) => includeDeleted || lt.team.status !== "DELETED")
      .map((lt) => toGroupTeamItem(lt, { includeStatus: includeDeleted })),
  }));
  const standingsByGroup = await buildGroupsStandings({
    edition: {
      id: league.id,
      winPoints: league.winPoints,
      lossPoints: league.lossPoints,
      groupRoundType: league.groupRoundType,
    },
    groups: prepared,
  });
  return {
    format: league.format,
    groups: prepared.map((g) => ({
      ...g,
      standings: standingsByGroup.get(g.id)?.standings ?? [],
    })),
  };
}

export default { listPublicGroups };
