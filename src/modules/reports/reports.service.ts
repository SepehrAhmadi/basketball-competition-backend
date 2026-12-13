import {
  queryPublicPlayerLeaders,
  queryPublicTeamLeaders,
  querySingleGameRecords,
} from "./lib/reports.queries.ts";
import type {
  PublicPlayerLeadersQuery,
  PublicRecordsQuery,
  PublicTeamLeadersQuery,
} from "./reports.validation.ts";

async function getPlayerLeaders(query: PublicPlayerLeadersQuery) {
  return queryPublicPlayerLeaders({
    scope: {
      seasonId: query.seasonId,
      ageCategoryId: query.ageCategoryId,
      seriesId: query.seriesId,
      editionId: query.editionId,
    },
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
    scope: {
      seasonId: query.seasonId,
      ageCategoryId: query.ageCategoryId,
      seriesId: query.seriesId,
      editionId: query.editionId,
    },
    metric: query.metric,
    minGames: query.minGames,
    search: query.search,
    page: query.page,
    pageSize: query.pageSize,
  });
}

async function getRecords(query: PublicRecordsQuery) {
  return querySingleGameRecords({
    seasonId: query.seasonId,
    ageCategoryId: query.ageCategoryId,
    seriesId: query.seriesId,
    editionId: query.editionId,
  });
}

export default {
  getPlayerLeaders,
  getTeamLeaders,
  getRecords,
};
