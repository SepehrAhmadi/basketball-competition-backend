import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
import { lockLeagueEdition } from "../../../leagues/editions/lib/league-edition.locks.ts";
import { createOrReactivateLeagueTeamInTx } from "../../../leagues/editions/lib/league-team.writes.ts";
import { expireStaleLeagueRegistrationRequests } from "../lib/league-registration-request.lifecycle.ts";
import {
  leagueRegistrationRequestInclude,
  loadTeamEligibilitySnapshots,
  toAdminLeagueRegistrationRequestItem,
} from "../lib/league-registration-request.mapper.ts";
import {
  evaluateApproveRequest,
  type ApproveLockCode,
  type LeagueRegistrationDirectionValue,
  type LeagueRegistrationRequestStatusValue,
} from "../lib/league-registration-request.rules.ts";
import {
  LEGACY_ADMIN_SCOPE,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

function requestScopeWhere(
  scope: TenantScope,
): Prisma.LeagueRegistrationRequestWhereInput {
  return scope.mode === "ORGANIZER"
    ? { leagueEdition: { organizerId: scope.organizerId } }
    : {};
}

export interface AdminRegistrationRequestsQuery {
  page: number;
  pageSize: number;
  direction?: LeagueRegistrationDirectionValue;
  status?: LeagueRegistrationRequestStatusValue;
  editionId?: number;
  seriesId?: number;
  seasonId?: number;
  organizationId?: number;
  search?: string;
}

function throwApproveDenial(code: ApproveLockCode): never {
  switch (code) {
    case "NOT_PENDING":
      throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
    case "EDITION_STATUS_CLOSED":
      throw new AppError(409, messages.error.leagueEdition.registrationClosed);
    case "WINDOW_CLOSED":
      throw new AppError(409, messages.error.leagueRegistrationRequest.windowClosed);
    case "CAPACITY_FULL":
      throw new AppError(409, messages.error.leagueEdition.capacityFull);
    case "TEAM_NOT_ACTIVE":
    case "ORG_NOT_ACTIVE":
      throw new AppError(400, messages.error.leagueRegistrationRequest.teamNotActive);
    case "NO_SEASON_ROSTER":
      throw new AppError(400, messages.error.leagueRegistrationRequest.noSeasonRoster);
    case "ALREADY_REGISTERED":
      throw new AppError(
        409,
        messages.error.leagueRegistrationRequest.alreadyRegistered,
      );
  }
}

async function listRequests(
  query: AdminRegistrationRequestsQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const scopeWhere = requestScopeWhere(scope);
  await expireStaleLeagueRegistrationRequests(
    new Date(),
    query.editionId
      ? { AND: [scopeWhere, { leagueEditionId: query.editionId }] }
      : scope.mode === "ORGANIZER"
        ? scopeWhere
        : undefined,
  );

  const filters: Prisma.LeagueRegistrationRequestWhereInput[] = [];
  if (scope.mode === "ORGANIZER") filters.push(scopeWhere);
  if (query.direction) filters.push({ direction: query.direction });
  if (query.status) filters.push({ status: query.status });
  if (query.editionId) filters.push({ leagueEditionId: query.editionId });
  if (query.organizationId) filters.push({ organizationId: query.organizationId });
  if (query.seriesId || query.seasonId) {
    filters.push({
      leagueEdition: {
        ...(query.seriesId ? { seriesId: query.seriesId } : {}),
        ...(query.seasonId
          ? { ageCategoryCutoff: { seasonId: query.seasonId } }
          : {}),
      },
    });
  }
  const search = query.search?.trim();
  if (search) {
    filters.push({
      OR: [
        { team: { name: { contains: search } } },
        { organization: { name: { contains: search } } },
        { leagueEdition: { series: { name: { contains: search } } } },
        { requestedBy: { fullName: { contains: search } } },
      ],
    });
  }

  const where: Prisma.LeagueRegistrationRequestWhereInput =
    filters.length > 0 ? { AND: filters } : {};

  // PENDING queue is strictly FIFO (oldest first); terminal states newest reviewed first.
  const orderBy: Prisma.LeagueRegistrationRequestOrderByWithRelationInput[] =
    query.status === "PENDING"
      ? [{ createdAt: "asc" }, { id: "asc" }]
      : query.status
        ? [{ reviewedAt: "desc" }, { updatedAt: "desc" }, { id: "desc" }]
        : [{ createdAt: "desc" }, { id: "desc" }];

  const [rows, total] = await prisma.$transaction([
    prisma.leagueRegistrationRequest.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueRegistrationRequestInclude,
    }),
    prisma.leagueRegistrationRequest.count({ where }),
  ]);

  const snapshots = await loadTeamEligibilitySnapshots(rows);

  return {
    items: rows.map((row) =>
      toAdminLeagueRegistrationRequestItem(row, snapshots.get(row.id)!),
    ),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getSummary(scope: TenantScope = LEGACY_ADMIN_SCOPE) {
  const scopeWhere = requestScopeWhere(scope);
  await expireStaleLeagueRegistrationRequests(
    new Date(),
    scope.mode === "ORGANIZER" ? scopeWhere : undefined,
  );
  const pendingCount = await prisma.leagueRegistrationRequest.count({
    where: {
      ...scopeWhere,
      status: "PENDING",
      direction: "CLUB_REQUEST",
    },
  });
  return { pendingCount };
}

async function approveRequest(
  requestId: number,
  reviewerUserId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const scopeWhere = requestScopeWhere(scope);
  await expireStaleLeagueRegistrationRequests(new Date(), {
    AND: [{ id: requestId }, scopeWhere],
  });

  const initial = await prisma.leagueRegistrationRequest.findFirst({
    where: { id: requestId, ...scopeWhere },
    select: {
      id: true,
      leagueEditionId: true,
      teamId: true,
      status: true,
      direction: true,
    },
  });
  if (!initial) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }
  if (initial.direction !== "CLUB_REQUEST") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }
  if (initial.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const { updated, createdLeagueTeamId } = await runReadCommittedTransaction(
    async (tx) => {
      // Global lock order: league_editions -> league_teams -> league_groups
      await lockLeagueEdition(tx, initial.leagueEditionId);

      const reqRow = await tx.leagueRegistrationRequest.findFirst({
        where: { id: requestId, ...scopeWhere },
        include: {
          team: {
            select: {
              id: true,
              status: true,
              organization: { select: { id: true, status: true } },
            },
          },
          leagueEdition: {
            select: {
              id: true,
              status: true,
              rosterDeadline: true,
              maxTeams: true,
              ageCategoryCutoff: { select: { seasonId: true } },
            },
          },
        },
      });
      if (!reqRow) {
        throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
      }

      const seasonId = reqRow.leagueEdition.ageCategoryCutoff.seasonId;

      const [activeTeamsCount, seasonRosterCount, existingLeagueTeam] =
        await Promise.all([
          tx.leagueTeam.count({
            where: {
              leagueEditionId: reqRow.leagueEditionId,
              status: "ACTIVE",
              team: { status: { not: "DELETED" } },
            },
          }),
          tx.teamMember.count({
            where: {
              teamId: reqRow.teamId,
              status: "ACTIVE",
              user: { status: "ACTIVE" },
            },
          }),
          tx.leagueTeam.findUnique({
            where: {
              leagueEditionId_teamId: {
                leagueEditionId: reqRow.leagueEditionId,
                teamId: reqRow.teamId,
              },
            },
            select: { status: true },
          }),
        ]);

      if (reqRow.direction !== "CLUB_REQUEST") {
        throw new AppError(
          409,
          messages.error.leagueRegistrationRequest.directionMismatch,
        );
      }

      const denial = evaluateApproveRequest({
        requestStatus: reqRow.status,
        editionStatus: reqRow.leagueEdition.status,
        rosterDeadline: reqRow.leagueEdition.rosterDeadline,
        activeTeamsCount,
        maxTeams: reqRow.leagueEdition.maxTeams,
        teamStatus: reqRow.team.status,
        organizationStatus: reqRow.team.organization.status,
        seasonRosterCount,
        alreadyActiveInEdition: existingLeagueTeam?.status === "ACTIVE",
      });
      if (denial !== null) throwApproveDenial(denial);

      const createdTeamRow = await createOrReactivateLeagueTeamInTx(tx, {
        leagueEditionId: reqRow.leagueEditionId,
        teamId: reqRow.teamId,
      });

      const approved = await tx.leagueRegistrationRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          pendingKey: null,
          reviewedByUserId: reviewerUserId,
          reviewedAt: new Date(),
          resultingLeagueTeamId: createdTeamRow.id,
        },
        include: leagueRegistrationRequestInclude,
      });

      return { updated: approved, createdLeagueTeamId: createdTeamRow.id };
    },
  );

  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return {
    item: toAdminLeagueRegistrationRequestItem(
      updated,
      snapshots.get(updated.id)!,
    ),
    notifyMeta: {
      requestId: updated.id,
      editionId: updated.leagueEditionId,
      teamId: updated.teamId,
      organizationId: updated.organizationId,
      leagueTeamId: createdLeagueTeamId,
      seasonId: updated.leagueEdition.ageCategoryCutoff.seasonId,
      teamName: updated.team.name,
      leagueName: updated.leagueEdition.series.name,
    },
  };
}

async function rejectRequest(
  requestId: number,
  input: { responseNote?: string },
  reviewerUserId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const scopeWhere = requestScopeWhere(scope);
  await expireStaleLeagueRegistrationRequests(new Date(), {
    AND: [{ id: requestId }, scopeWhere],
  });

  const existing = await prisma.leagueRegistrationRequest.findFirst({
    where: { id: requestId, ...scopeWhere },
    select: { id: true, status: true, direction: true },
  });
  if (!existing) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }
  if (existing.direction !== "CLUB_REQUEST") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }
  if (existing.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const now = new Date();
  const result = await prisma.leagueRegistrationRequest.updateMany({
    where: {
      id: requestId,
      ...scopeWhere,
      status: "PENDING",
      direction: "CLUB_REQUEST",
    },
    data: {
      status: "REJECTED",
      pendingKey: null,
      responseNote: input.responseNote?.trim() || null,
      reviewedByUserId: reviewerUserId,
      reviewedAt: now,
    },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const updated = await prisma.leagueRegistrationRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: leagueRegistrationRequestInclude,
  });
  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return {
    item: toAdminLeagueRegistrationRequestItem(
      updated,
      snapshots.get(updated.id)!,
    ),
    notifyMeta: {
      requestId: updated.id,
      editionId: updated.leagueEditionId,
      teamId: updated.teamId,
      organizationId: updated.organizationId,
      teamName: updated.team.name,
      leagueName: updated.leagueEdition.series.name,
      responseNote: updated.responseNote,
    },
  };
}

async function cancelInvite(
  requestId: number,
  actorUserId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const scopeWhere = requestScopeWhere(scope);
  await expireStaleLeagueRegistrationRequests(new Date(), {
    AND: [{ id: requestId }, scopeWhere],
  });

  const existing = await prisma.leagueRegistrationRequest.findFirst({
    where: { id: requestId, ...scopeWhere },
    select: { id: true, status: true, direction: true },
  });
  if (!existing) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }
  if (existing.direction !== "ORGANIZER_INVITE") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }
  if (existing.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const result = await prisma.leagueRegistrationRequest.updateMany({
    where: {
      id: requestId,
      ...scopeWhere,
      status: "PENDING",
      direction: "ORGANIZER_INVITE",
    },
    data: {
      status: "CANCELED",
      pendingKey: null,
      reviewedByUserId: actorUserId,
      reviewedAt: new Date(),
    },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const updated = await prisma.leagueRegistrationRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: leagueRegistrationRequestInclude,
  });
  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return {
    item: toAdminLeagueRegistrationRequestItem(
      updated,
      snapshots.get(updated.id)!,
    ),
    notifyMeta: {
      requestId: updated.id,
      editionId: updated.leagueEditionId,
      teamId: updated.teamId,
      organizationId: updated.organizationId,
      teamName: updated.team.name,
      leagueName: updated.leagueEdition.series.name,
    },
  };
}

export default {
  listRequests,
  getSummary,
  approveRequest,
  rejectRequest,
  cancelInvite,
};
