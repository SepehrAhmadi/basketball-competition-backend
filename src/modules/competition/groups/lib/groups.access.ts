import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { CompetitionEdition } from "../../lib/competition.access.ts";
import {
  loadActiveLeagueTeam,
  loadCompetitionEdition,
  unwrap,
} from "../../lib/competition.access.ts";
import { getGroupsLockReason } from "./groups.rules.ts";

export { loadActiveLeagueTeam };

export type GroupsEdition = CompetitionEdition;

export function loadGroupsEdition(
  leagueEditionId: number,
  options?: { hideInactiveFrom?: Actor },
): Promise<GroupsEdition> {
  return loadCompetitionEdition(leagueEditionId, options);
}

export function assertGroupsEditable(league: GroupsEdition): void {
  if (getGroupsLockReason(league.status) !== null)
    throw new AppError(409, messages.error.leagueEdition.finishedLocked);
}

export async function loadGroup(leagueEditionId: number, groupId: number) {
  const group = await prisma.group.findFirst({
    where: { id: groupId, leagueEditionId },
  });
  if (!group) throw new AppError(404, messages.error.group.notFound);
  return group;
}

// The loaders run together, but errors surface in the documented order:
// league 404 Ã¢â€ â€™ FINISHED 409 Ã¢â€ â€™ group 404 Ã¢â€ â€™ league team 404.
export async function loadAssignmentContext(
  leagueEditionId: number,
  groupId: number,
  leagueTeamId: number,
) {
  const [league, group, leagueTeam] = await Promise.allSettled([
    loadGroupsEdition(leagueEditionId),
    loadGroup(leagueEditionId, groupId),
    loadActiveLeagueTeam(leagueEditionId, leagueTeamId),
  ]);
  const loadedLeague = unwrap(league);
  assertGroupsEditable(loadedLeague);
  return {
    league: loadedLeague,
    group: unwrap(group),
    leagueTeam: unwrap(leagueTeam),
  };
}

export async function loadRemovalContext(leagueEditionId: number, groupId: number) {
  const [league, group] = await Promise.allSettled([
    loadGroupsEdition(leagueEditionId),
    loadGroup(leagueEditionId, groupId),
  ]);
  const loadedLeague = unwrap(league);
  assertGroupsEditable(loadedLeague);
  return { league: loadedLeague, group: unwrap(group) };
}
