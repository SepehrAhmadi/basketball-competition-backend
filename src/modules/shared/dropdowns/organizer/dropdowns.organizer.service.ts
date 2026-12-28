import dropdownsService from "../dropdowns.service.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";
import type {
  LeagueSeriesStatus,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";

interface SearchQuery {
  search?: string;
  page: number;
  pageSize: number;
}

function getSeasonsDropdown(organizerId: number, query: SearchQuery) {
  return dropdownsService.getSeasonsDropdown(query, organizerScope(organizerId));
}

function getAgeCategoriesDropdown(query: SearchQuery) {
  return dropdownsService.getAgeCategoriesDropdown(query);
}

function getOrganizationsDropdown(query: SearchQuery) {
  return dropdownsService.getOrganizationsDropdown(query);
}

function getLeagueSeriesDropdown(
  organizerId: number,
  query: SearchQuery & {
    ageCategoryId?: number;
    status?: LeagueSeriesStatus;
  },
) {
  return dropdownsService.getLeagueSeriesDropdown(
    query,
    organizerScope(organizerId),
  );
}

function getLeagueEditionsDropdown(
  organizerId: number,
  query: SearchQuery & {
    seasonId?: number;
    ageCategoryId?: number;
    seriesId?: number;
    status?: LeagueStatus;
  },
) {
  return dropdownsService.getLeagueEditionsDropdown(
    query,
    organizerScope(organizerId),
  );
}

function getLeagueGroupsDropdown(
  organizerId: number,
  query: SearchQuery & { leagueEditionId: number },
) {
  return dropdownsService.getLeagueGroupsDropdown(
    query,
    organizerScope(organizerId),
  );
}

function getLeagueTeamsDropdown(
  organizerId: number,
  query: SearchQuery & { leagueEditionId: number; groupId?: number },
) {
  return dropdownsService.getLeagueTeamsDropdown(
    query,
    organizerScope(organizerId),
  );
}

export default {
  getSeasonsDropdown,
  getAgeCategoriesDropdown,
  getOrganizationsDropdown,
  getLeagueSeriesDropdown,
  getLeagueEditionsDropdown,
  getLeagueGroupsDropdown,
  getLeagueTeamsDropdown,
};
