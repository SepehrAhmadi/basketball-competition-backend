import leagueTeamsAdminService from "../../admin/league-team/league-teams.admin.service.ts";
import leagueTeamsService, {
  type EligibleTeamsQuery,
  type LeagueTeamsQuery,
} from "../../services/league-teams.service.ts";
import leagueRosterService, {
  type MembersQuery,
} from "../../services/league-roster.service.ts";
import type { CandidatesQuery } from "../../lib/league-edition.candidates.ts";
import type { Actor } from "../../../../../authz/actor.ts";
import { organizerScope } from "../../../../../authz/tenant-scope.ts";

function listLeagueTeams(
  organizerId: number,
  editionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
) {
  return leagueTeamsAdminService.listLeagueTeams(
    editionId,
    query,
    actor,
    organizerScope(organizerId),
  );
}

function listEligibleTeams(
  organizerId: number,
  editionId: number,
  query: EligibleTeamsQuery,
  actor: Actor,
) {
  return leagueTeamsService.listEligibleTeams(editionId, query, actor, {
    allowInactive: true,
    organizerId: organizerScope(organizerId).organizerId,
  });
}

function registerOrInviteTeam(
  organizerId: number,
  editionId: number,
  input: { teamId: number; note?: string },
  actor: Actor,
) {
  return leagueTeamsAdminService.registerOrInviteTeam(
    editionId,
    input,
    actor,
    organizerScope(organizerId),
  );
}

async function unregisterTeam(
  organizerId: number,
  editionId: number,
  leagueTeamId: number,
  actor: Actor,
) {
  const scope = organizerScope(organizerId);
  const notifyMeta =
    await leagueTeamsAdminService.loadUnregisterNotificationContext(
      editionId,
      leagueTeamId,
      actor,
      scope,
    );
  await leagueTeamsService.unregisterTeam(editionId, leagueTeamId, actor, {
    allowInactive: true,
    organizerId: scope.organizerId,
  });
  return notifyMeta;
}

function listMembers(
  organizerId: number,
  editionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
) {
  return leagueTeamsAdminService.listMembers(
    editionId,
    leagueTeamId,
    query,
    actor,
    organizerScope(organizerId),
  );
}

function listCandidates(
  organizerId: number,
  editionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
) {
  return leagueTeamsAdminService.listCandidates(
    editionId,
    leagueTeamId,
    query,
    actor,
    organizerScope(organizerId),
  );
}

function addMembers(
  organizerId: number,
  editionId: number,
  leagueTeamId: number,
  teamMemberIds: number[],
  actor: Actor,
) {
  return leagueTeamsAdminService.addMembers(
    editionId,
    leagueTeamId,
    teamMemberIds,
    actor,
    organizerScope(organizerId),
  );
}

async function removeMember(
  organizerId: number,
  editionId: number,
  leagueTeamId: number,
  memberId: number,
  actor: Actor,
) {
  const scope = organizerScope(organizerId);
  const notifyMeta =
    await leagueTeamsAdminService.loadRemoveMemberNotificationContext(
      editionId,
      leagueTeamId,
      memberId,
      actor,
      scope,
    );
  await leagueRosterService.removeMember(
    editionId,
    leagueTeamId,
    memberId,
    actor,
    { allowInactive: true, organizerId: scope.organizerId },
  );
  return notifyMeta;
}

export default {
  listLeagueTeams,
  listEligibleTeams,
  registerOrInviteTeam,
  unregisterTeam,
  listMembers,
  listCandidates,
  addMembers,
  removeMember,
};
