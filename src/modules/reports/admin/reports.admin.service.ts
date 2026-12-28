import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import { jalaliToGregorianOrNull } from "../../../utils/date.util.ts";
import { queryPlayerGameLog } from "../lib/reports.queries.ts";
import {
  queryAdminAuditReport,
  queryAdminCompetitionsReport,
  queryAdminDashboard,
  queryAdminOrganizationsReport,
  queryAdminPlayersReport,
  queryAdminTeamDetailReport,
  queryAdminTeamsReport,
} from "../lib/reports.admin.queries.ts";
import type { ReportScopeFilter } from "../lib/reports.types.ts";
import type {
  AdminAuditReportQuery,
  AdminCompetitionsReportQuery,
  AdminOrganizationsReportQuery,
  AdminPlayerGameLogQuery,
  AdminPlayersReportQuery,
  AdminTeamDetailQuery,
  AdminTeamsReportQuery,
} from "./reports.admin.validation.ts";

function toScopeFilter(input: {
  seasonId?: number;
  ageCategoryId?: number;
  seriesId?: number;
  editionId?: number;
  organizationId?: number;
  teamId?: number;
  dateFrom?: string;
  dateTo?: string;
}): ReportScopeFilter {
  return {
    seasonId: input.seasonId,
    ageCategoryId: input.ageCategoryId,
    seriesId: input.seriesId,
    editionId: input.editionId,
    organizationId: input.organizationId,
    teamId: input.teamId,
    dateFrom: jalaliToGregorianOrNull(input.dateFrom) ?? undefined,
    dateTo: jalaliToGregorianOrNull(input.dateTo) ?? undefined,
  };
}

async function getDashboard() {
  return queryAdminDashboard();
}

async function getPlayersReport(query: AdminPlayersReportQuery) {
  const result = await queryAdminPlayersReport({
    scope: toScopeFilter(query),
    minGames: query.minGames,
    search: query.search,
    mode: query.mode,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    page: query.page,
    pageSize: query.pageSize,
  });
  return {
    mode: query.mode,
    ...result,
  };
}

async function getPlayerGameLog(
  userId: number,
  query: AdminPlayerGameLogQuery,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true },
  });
  if (!user || user.status === "DELETED") {
    throw new AppError(404, messages.error.user.notFound);
  }
  return queryPlayerGameLog(
    userId,
    toScopeFilter(query),
    {
      page: query.page,
      pageSize: query.pageSize,
    },
    { includeDraftAndInactive: true },
  );
}

async function getTeamsReport(query: AdminTeamsReportQuery) {
  const result = await queryAdminTeamsReport({
    scope: toScopeFilter(query),
    minGames: query.minGames,
    search: query.search,
    mode: query.mode,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    page: query.page,
    pageSize: query.pageSize,
  });
  return {
    mode: query.mode,
    ...result,
  };
}

async function getTeamDetail(teamId: number, query: AdminTeamDetailQuery) {
  return queryAdminTeamDetailReport(teamId, toScopeFilter(query));
}

async function getCompetitionsReport(query: AdminCompetitionsReportQuery) {
  return queryAdminCompetitionsReport(toScopeFilter(query));
}

async function getOrganizationsReport(query: AdminOrganizationsReportQuery) {
  return queryAdminOrganizationsReport({
    scope: toScopeFilter(query),
    search: query.search,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    page: query.page,
    pageSize: query.pageSize,
  });
}

async function getAuditReport(query: AdminAuditReportQuery) {
  return queryAdminAuditReport(toScopeFilter(query), query.limit);
}

export default {
  getDashboard,
  getPlayersReport,
  getPlayerGameLog,
  getTeamsReport,
  getTeamDetail,
  getCompetitionsReport,
  getOrganizationsReport,
  getAuditReport,
};
