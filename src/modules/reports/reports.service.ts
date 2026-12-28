import { jalaliToGregorianOrNull } from "../../utils/date.util.ts";
import {
  queryPublicPlayerLeaders,
  queryPublicTeamLeaders,
  querySingleGameRecords,
} from "./lib/reports.queries.ts";
import type { ReportScopeFilter } from "./lib/reports.types.ts";
import type {
  PublicPlayerLeadersQuery,
  PublicRecordsQuery,
  PublicTeamLeadersQuery,
} from "./reports.validation.ts";

function toPublicScope(query: PublicRecordsQuery): ReportScopeFilter {
  return {
    organizerId: query.organizerId,
    province: query.province,
    city: query.city,
    seasonId: query.seasonId,
    ageCategoryId: query.ageCategoryId,
    seriesId: query.seriesId,
    editionId: query.editionId,
    dateFrom: jalaliToGregorianOrNull(query.dateFrom) ?? undefined,
    dateTo: jalaliToGregorianOrNull(query.dateTo) ?? undefined,
  };
}

async function getPlayerLeaders(query: PublicPlayerLeadersQuery) {
  return queryPublicPlayerLeaders({
    scope: toPublicScope(query),
    metric: query.metric,
    minGames: query.minGames,
    minAttempts: query.minAttempts,
    search: query.search,
    page: query.page,
    pageSize: query.pageSize,
  });
}

async function getTeamLeaders(query: PublicTeamLeadersQuery) {
  return queryPublicTeamLeaders({
    scope: toPublicScope(query),
    metric: query.metric,
    minGames: query.minGames,
    search: query.search,
    page: query.page,
    pageSize: query.pageSize,
  });
}

async function getRecords(query: PublicRecordsQuery) {
  return querySingleGameRecords(toPublicScope(query));
}

export default {
  getPlayerLeaders,
  getTeamLeaders,
  getRecords,
};
