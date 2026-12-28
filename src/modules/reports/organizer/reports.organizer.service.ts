import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import { jalaliToGregorianOrNull } from "../../../utils/date.util.ts";
import { queryPlayerGameLog } from "../lib/reports.queries.ts";
import {
  queryAdminAuditReport,
  queryAdminCompetitionsReport,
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
} from "../admin/reports.admin.validation.ts";

function toOrganizerScopeFilter(
  organizerId: number,
  input: {
    seasonId?: number;
    ageCategoryId?: number;
    seriesId?: number;
    editionId?: number;
    organizationId?: number;
    teamId?: number;
    dateFrom?: string;
    dateTo?: string;
  },
): ReportScopeFilter {
  return {
    organizerId,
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

async function getPlayersReport(
  organizerId: number,
  query: AdminPlayersReportQuery,
) {
  const result = await queryAdminPlayersReport({
    scope: toOrganizerScopeFilter(organizerId, query),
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
  organizerId: number,
  userId: number,
  query: AdminPlayerGameLogQuery,
) {
  const [user, membership] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    }),
    prisma.leagueTeamMember.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        leagueTeam: {
          status: "ACTIVE",
          leagueEdition: { organizerId },
        },
      },
      select: { id: true },
    }),
  ]);
  if (!user || user.status === "DELETED" || !membership) {
    throw new AppError(404, messages.error.user.notFound);
  }
  return queryPlayerGameLog(
    userId,
    toOrganizerScopeFilter(organizerId, query),
    {
      page: query.page,
      pageSize: query.pageSize,
    },
    { includeDraftAndInactive: true },
  );
}

async function getTeamsReport(
  organizerId: number,
  query: AdminTeamsReportQuery,
) {
  const result = await queryAdminTeamsReport({
    scope: toOrganizerScopeFilter(organizerId, query),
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

async function getTeamDetail(
  organizerId: number,
  teamId: number,
  query: AdminTeamDetailQuery,
) {
  return queryAdminTeamDetailReport(
    teamId,
    toOrganizerScopeFilter(organizerId, query),
  );
}

async function getCompetitionsReport(
  organizerId: number,
  query: AdminCompetitionsReportQuery,
) {
  return queryAdminCompetitionsReport(
    toOrganizerScopeFilter(organizerId, query),
  );
}

async function getOrganizationsReport(
  organizerId: number,
  query: AdminOrganizationsReportQuery,
) {
  return queryAdminOrganizationsReport({
    scope: toOrganizerScopeFilter(organizerId, query),
    search: query.search,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
    page: query.page,
    pageSize: query.pageSize,
  });
}

async function getAuditReport(
  organizerId: number,
  query: AdminAuditReportQuery,
) {
  return queryAdminAuditReport(
    toOrganizerScopeFilter(organizerId, query),
    query.limit,
  );
}

export default {
  getPlayersReport,
  getPlayerGameLog,
  getTeamsReport,
  getTeamDetail,
  getCompetitionsReport,
  getOrganizationsReport,
  getAuditReport,
};
