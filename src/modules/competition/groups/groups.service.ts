import prisma from "../../../config/db.config.ts";
import type { Actor } from "../../../authz/actor.ts";
import { isGroupedFormat } from "../format/lib/format.rules.ts";
import { isLeagueFinished } from "../../leagues/editions/lib/league-edition.rules.ts";
import { effectiveQualifiers } from "./lib/groups.rules.ts";
import { loadGroupsEdition } from "./lib/groups.access.ts";
import { groupWithTeamsInclude } from "./lib/groups.queries.ts";
import { toGroupTeamItem } from "./lib/groups.mapper.ts";
import { buildGroupsStandings } from "../standings/lib/standings.build.ts";
import { toEditionSummary } from "../../leagues/editions/lib/league-edition.mapper.ts";

async function listPublicGroups(leagueEditionId: number, actor: Actor) {
  const leagueEdition = await loadGroupsEdition(leagueEditionId, { hideInactiveFrom: actor });
  if (!isGroupedFormat(leagueEdition.format)) {
    return { edition: toEditionSummary(leagueEdition), groups: [] };
  }
  const includeDeleted = isLeagueFinished(leagueEdition.status);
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
      leagueEdition.defaultQualifiersPerGroup,
    ),
    teams: g.teams
      .map((t) => t.leagueTeam)
      .filter((lt) => includeDeleted || lt.team.status !== "DELETED")
      .map((lt) => toGroupTeamItem(lt, { includeStatus: includeDeleted })),
  }));
  const standingsByGroup = await buildGroupsStandings({
    edition: {
      id: leagueEdition.id,
      winPoints: leagueEdition.winPoints,
      lossPoints: leagueEdition.lossPoints,
      groupRoundType: leagueEdition.groupRoundType,
    },
    groups: prepared,
  });
  return {
    edition: toEditionSummary(leagueEdition),
    groups: prepared.map((g) => ({
      ...g,
      standings: standingsByGroup.get(g.id)?.standings ?? [],
    })),
  };
}

export default { listPublicGroups };
