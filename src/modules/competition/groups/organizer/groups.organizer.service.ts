import groupsAdminService from "../admin/groups.admin.service.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

function listGroups(organizerId: number, editionId: number) {
  return groupsAdminService.listGroups(editionId, organizerScope(organizerId));
}

function listUnassignedTeams(
  organizerId: number,
  editionId: number,
  query: { page: number; pageSize: number; search?: string },
) {
  return groupsAdminService.listUnassignedTeams(
    editionId,
    query,
    organizerScope(organizerId),
  );
}

function createGroup(
  organizerId: number,
  editionId: number,
  input: { name: string; qualifiersOverride?: number | null },
) {
  return groupsAdminService.createGroup(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

function updateGroup(
  organizerId: number,
  editionId: number,
  groupId: number,
  input: { name?: string; qualifiersOverride?: number | null },
) {
  return groupsAdminService.updateGroup(
    editionId,
    groupId,
    input,
    organizerScope(organizerId),
  );
}

function deleteGroup(organizerId: number, editionId: number, groupId: number) {
  return groupsAdminService.deleteGroup(
    editionId,
    groupId,
    organizerScope(organizerId),
  );
}

function assignTeam(
  organizerId: number,
  editionId: number,
  groupId: number,
  leagueTeamId: number,
) {
  return groupsAdminService.assignTeam(
    editionId,
    groupId,
    leagueTeamId,
    organizerScope(organizerId),
  );
}

function removeTeam(
  organizerId: number,
  editionId: number,
  groupId: number,
  leagueTeamId: number,
) {
  return groupsAdminService.removeTeam(
    editionId,
    groupId,
    leagueTeamId,
    organizerScope(organizerId),
  );
}

export default {
  listGroups,
  listUnassignedTeams,
  createGroup,
  updateGroup,
  deleteGroup,
  assignTeam,
  removeTeam,
};
