import leagueSeriesAdminService from "../admin/league-series.admin.service.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

interface OrganizerLeagueSeriesListQuery {
  page: number;
  pageSize: number;
  search?: string;
  ageCategoryId?: number;
  status?: "ACTIVE" | "INACTIVE";
}

function listSeries(organizerId: number, query: OrganizerLeagueSeriesListQuery) {
  return leagueSeriesAdminService.listSeries(query, organizerScope(organizerId));
}

function getSeriesById(organizerId: number, seriesId: number) {
  return leagueSeriesAdminService.getSeriesById(
    seriesId,
    organizerScope(organizerId),
  );
}

function createSeries(
  organizerId: number,
  input: { name: string; ageCategoryId: number },
  file?: Express.Multer.File,
) {
  return leagueSeriesAdminService.createSeries(
    input,
    file,
    organizerScope(organizerId),
  );
}

function updateSeries(
  organizerId: number,
  seriesId: number,
  input: { name: string; removeLogo?: boolean },
  file?: Express.Multer.File,
) {
  return leagueSeriesAdminService.updateSeries(
    seriesId,
    input,
    file,
    organizerScope(organizerId),
  );
}

function deleteSeries(organizerId: number, seriesId: number) {
  return leagueSeriesAdminService.deleteSeries(
    seriesId,
    organizerScope(organizerId),
  );
}

function updateSeriesStatus(
  organizerId: number,
  seriesId: number,
  status: "ACTIVE" | "INACTIVE",
) {
  return leagueSeriesAdminService.updateSeriesStatus(
    seriesId,
    status,
    organizerScope(organizerId),
  );
}

export default {
  listSeries,
  getSeriesById,
  createSeries,
  updateSeries,
  deleteSeries,
  updateSeriesStatus,
};
