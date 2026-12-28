import cutoffsAdminService from "../../admin/age-category-cutoffs/age-category-cutoffs.admin.service.ts";
import { organizerScope } from "../../../../authz/tenant-scope.ts";

interface ListOrganizerCutoffsQuery {
  page: number;
  pageSize: number;
  ageCategoryId?: number;
  seasonId?: number;
}

function listCutoffs(organizerId: number, query: ListOrganizerCutoffsQuery) {
  return cutoffsAdminService.listCutoffs(query, organizerScope(organizerId));
}

function getCutoffById(organizerId: number, cutoffId: number) {
  return cutoffsAdminService.getCutoffById(cutoffId, organizerScope(organizerId));
}

function createCutoff(
  organizerId: number,
  input: {
    ageCategoryId: number;
    seasonId: number;
    minBirthDate?: string | null;
  },
) {
  return cutoffsAdminService.createCutoff(input, organizerScope(organizerId));
}

function updateCutoff(
  organizerId: number,
  cutoffId: number,
  input: { seasonId?: number; minBirthDate?: string | null },
) {
  return cutoffsAdminService.updateCutoff(
    cutoffId,
    input,
    organizerScope(organizerId),
  );
}

function deleteCutoff(organizerId: number, cutoffId: number) {
  return cutoffsAdminService.deleteCutoff(cutoffId, organizerScope(organizerId));
}

export default {
  listCutoffs,
  getCutoffById,
  createCutoff,
  updateCutoff,
  deleteCutoff,
};
