import leagueEditionsAdminService from "../../admin/edition/league-editions.admin.service.ts";
import { organizerScope } from "../../../../../authz/tenant-scope.ts";
import type {
  LeagueRegistrationModeValue,
  LeagueStatusValue,
} from "../../lib/league-edition.rules.ts";

interface OrganizerLeagueEditionListQuery {
  page: number;
  pageSize: number;
  status?: LeagueStatusValue;
  seasonId?: number;
  seriesId?: number;
  ageCategoryId?: number;
  search?: string;
}

interface CreateOrganizerLeagueEditionInput {
  seriesId: number;
  seasonId: number;
  startDate?: string | null;
  endDate?: string | null;
  rosterDeadline?: string | null;
  description?: string | null;
  maxTeams?: number | null;
  registrationMode?: LeagueRegistrationModeValue;
  minPlayersPerTeam?: number | null;
  maxPlayersPerTeam?: number | null;
}

interface UpdateOrganizerLeagueEditionInput {
  startDate?: string | null;
  endDate?: string | null;
  rosterDeadline?: string | null;
  description?: string | null;
  maxTeams?: number | null;
  registrationMode?: LeagueRegistrationModeValue;
  minPlayersPerTeam?: number | null;
  maxPlayersPerTeam?: number | null;
}

function listLeagueEditions(
  organizerId: number,
  query: OrganizerLeagueEditionListQuery,
) {
  return leagueEditionsAdminService.listLeagueEditions(
    query,
    organizerScope(organizerId),
  );
}

function getLeagueEditionById(organizerId: number, editionId: number) {
  return leagueEditionsAdminService.getLeagueEditionById(
    editionId,
    organizerScope(organizerId),
  );
}

function createLeagueEdition(
  organizerId: number,
  input: CreateOrganizerLeagueEditionInput,
) {
  return leagueEditionsAdminService.createLeagueEdition(
    input,
    organizerScope(organizerId),
  );
}

function updateLeagueEdition(
  organizerId: number,
  editionId: number,
  input: UpdateOrganizerLeagueEditionInput,
) {
  return leagueEditionsAdminService.updateLeagueEdition(
    editionId,
    input,
    organizerScope(organizerId),
  );
}

function deleteLeagueEdition(organizerId: number, editionId: number) {
  return leagueEditionsAdminService.deleteLeagueEdition(
    editionId,
    organizerScope(organizerId),
  );
}

function updateLeagueEditionStatus(
  organizerId: number,
  editionId: number,
  status: LeagueStatusValue,
) {
  return leagueEditionsAdminService.updateLeagueEditionStatus(
    editionId,
    status,
    organizerScope(organizerId),
  );
}

export default {
  listLeagueEditions,
  getLeagueEditionById,
  createLeagueEdition,
  updateLeagueEdition,
  deleteLeagueEdition,
  updateLeagueEditionStatus,
};
