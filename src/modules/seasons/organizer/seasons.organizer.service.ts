import seasonsService from "../season.service.ts";
import { organizerScope } from "../../../authz/tenant-scope.ts";

interface ListOrganizerSeasonsQuery {
  page: number;
  pageSize: number;
  includeInactive?: boolean;
  status?: "ACTIVE" | "INACTIVE";
}

interface CreateOrganizerSeasonInput {
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

interface UpdateOrganizerSeasonInput {
  name?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
}

function listSeasons(organizerId: number, query: ListOrganizerSeasonsQuery) {
  return seasonsService.listSeasons(
    { ...query, isAdmin: true },
    organizerScope(organizerId),
  );
}

function getSeasonById(organizerId: number, seasonId: number) {
  return seasonsService.getSeasonById(seasonId, true, organizerScope(organizerId));
}

function createSeason(organizerId: number, input: CreateOrganizerSeasonInput) {
  return seasonsService.createSeason(input, organizerScope(organizerId));
}

function updateSeason(
  organizerId: number,
  seasonId: number,
  input: UpdateOrganizerSeasonInput,
) {
  return seasonsService.updateSeason(seasonId, input, organizerScope(organizerId));
}

function deleteSeason(organizerId: number, seasonId: number) {
  return seasonsService.deleteSeason(seasonId, organizerScope(organizerId));
}

export default {
  listSeasons,
  getSeasonById,
  createSeason,
  updateSeason,
  deleteSeason,
};
