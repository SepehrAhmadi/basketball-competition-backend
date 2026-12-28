import prisma from "../../../../../config/db.config.ts";
import AppError from "../../../../../utils/appError.ts";
import { createModuleLogger } from "../../../../../logger/logger.ts";

const lifecycleLogger = createModuleLogger("league-lifecycle");
import { messages } from "../../../../../language/message.ts";
import type { Prisma } from "../../../../../prisma/generated/prisma/client.ts";
import {
  jalaliToGregorianOrNull,
  sameDate,
} from "../../../../../utils/date.util.ts";
import {
  leagueEditionInclude,
  toLeagueEditionResponse,
} from "../../lib/league-edition.mapper.ts";
import {
  advanceLeagueEditionIfExpired,
  initialStatusForDeadline,
} from "../../lib/league-edition.lifecycle.ts";
import {
  evaluateActiveRequirements,
  evaluateEditionCapacityLimits,
  evaluateEditionDelete,
  evaluateEditionStatusChange,
  evaluateRegistrationModeChange,
  type EditionCapacityDenial,
  type EditionDeleteDenial,
  type EditionStatusDenial,
  type LeagueRegistrationModeValue,
  type LeagueStatusValue,
} from "../../lib/league-edition.rules.ts";
import { buildEditionLocks } from "../../lib/league-edition.advisories.ts";
import {
  loadEditionLockFact,
  loadEditionLockFacts,
  lockLeagueEdition,
} from "../../lib/league-edition.locks.ts";
import { runReadCommittedTransaction } from "../../../../../shared/transaction.ts";
import { expireStaleLeagueRegistrationRequests } from "../../../../requests/league-registration/lib/league-registration-request.lifecycle.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerWhere,
  type TenantScope,
} from "../../../../../authz/tenant-scope.ts";

interface AdminLeagueEditionListQuery {
  page: number;
  pageSize: number;
  status?: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
  seasonId?: number;
  seriesId?: number;
  ageCategoryId?: number;
  search?: string;
}

interface CreateLeagueEditionInput {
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

interface UpdateLeagueEditionInput {
  startDate?: string | null;
  endDate?: string | null;
  rosterDeadline?: string | null;
  description?: string | null;
  maxTeams?: number | null;
  registrationMode?: LeagueRegistrationModeValue;
  minPlayersPerTeam?: number | null;
  maxPlayersPerTeam?: number | null;
}

type AdminEditionRow = Prisma.LeagueEditionGetPayload<{
  include: typeof leagueEditionInclude;
}>;

const DELETE_DENIAL_MESSAGES: Record<EditionDeleteDenial, string> = {
  STATUS_NOT_DELETABLE: messages.error.leagueEdition.deleteNotAllowed,
  HAS_TEAMS: messages.error.leagueEdition.hasTeams,
  HAS_GAMES: messages.error.leagueEdition.hasGames,
  HAS_BRACKET: messages.error.leagueEdition.hasBracket,
  HAS_PENDING_REQUESTS: messages.error.leagueEdition.hasPendingRequests,
};

function throwCapacityDenial(reason: EditionCapacityDenial): never {
  switch (reason) {
    case "MAX_TEAMS_BELOW_CURRENT":
      throw new AppError(409, messages.error.leagueEdition.maxTeamsBelowCurrent);
    case "MAX_PLAYERS_BELOW_MIN":
      throw new AppError(400, messages.error.leagueEdition.maxPlayersBelowMin);
    case "MAX_PLAYERS_BELOW_CURRENT":
      throw new AppError(409, messages.error.leagueEdition.maxPlayersBelowCurrent);
  }
}

function throwStatusDenial(reason: EditionStatusDenial): never {
  switch (reason) {
    case "HAS_GAMES":
      throw new AppError(409, messages.error.leagueEdition.hasGames);
    case "HAS_BRACKET":
      throw new AppError(409, messages.error.leagueEdition.hasBracket);
    case "DEADLINE_REQUIRED":
      throw new AppError(
        409,
        messages.error.leagueEdition.registrationRequiresValidDeadline,
      );
    case "MIN_TEAMS":
      throw new AppError(409, messages.error.leagueEdition.minTeamsRequired);
    case "TEAM_WITHOUT_PLAYERS":
      throw new AppError(409, messages.error.leagueEdition.teamWithoutPlayers);
  }
}

async function toAdminResponses(rows: AdminEditionRow[]) {
  const facts = await loadEditionLockFacts(rows.map((row) => row.id));
  return rows.map((row) => {
    const editionFacts = facts.get(row.id)!;
    return {
      ...toLeagueEditionResponse(row),
      pendingRequestsCount: editionFacts.pendingRequestsCount,
      pendingInvitesCount: editionFacts.pendingInvitesCount,
      ...buildEditionLocks({
        status: row.status,
        rosterDeadline: row.rosterDeadline,
        minPlayersPerTeam: row.minPlayersPerTeam,
        facts: editionFacts,
      }),
    };
  });
}

function assertDateOrder(startDate: Date | null, endDate: Date | null) {
  if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
    throw new AppError(400, messages.error.leagueEdition.endDateBeforeStartDate);
  }
}

async function listLeagueEditions(
  query: AdminLeagueEditionListQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  // Reads use the stored status; promotion is owned by the background job.
  const where: Prisma.LeagueEditionWhereInput = { ...organizerWhere(scope) };
  if (query.status) where.status = query.status;
  if (query.seriesId) where.seriesId = query.seriesId;
  if (query.seasonId || query.ageCategoryId) {
    where.ageCategoryCutoff = {
      ...(query.seasonId ? { seasonId: query.seasonId } : {}),
      ...(query.ageCategoryId ? { ageCategoryId: query.ageCategoryId } : {}),
    };
  }
  const search = query.search?.trim();
  if (search) where.series = { name: { contains: search } };

  const [items, total] = await prisma.$transaction([
    prisma.leagueEdition.findMany({
      where,
      orderBy: [
        { ageCategoryCutoff: { season: { startDate: "desc" } } },
        { id: "desc" },
      ],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueEditionInclude,
    }),
    prisma.leagueEdition.count({ where }),
  ]);

  return {
    items: await toAdminResponses(items),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getLeagueEditionById(
  editionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await prisma.leagueEdition.findFirst({
    where: { id: editionId, ...organizerWhere(scope) },
    include: leagueEditionInclude,
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  return (await toAdminResponses([leagueEdition]))[0];
}

/** Resolves the cutoff for the series' age category in the requested season. */
async function resolveCutoffForSeriesSeason(
  ageCategoryId: number,
  seasonId: number,
) {
  return prisma.ageCategoryCutoff.findUnique({
    where: { ageCategoryId_seasonId: { ageCategoryId, seasonId } },
    select: { id: true },
  });
}

async function createLeagueEdition(
  input: CreateLeagueEditionInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueSeries = await prisma.leagueSeries.findFirst({
    where: { id: input.seriesId, ...organizerWhere(scope) },
    select: { id: true, organizerId: true, ageCategoryId: true, status: true },
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);
  if (leagueSeries.status === "INACTIVE")
    throw new AppError(409, messages.error.leagueSeries.inactive);

  const season = await prisma.season.findFirst({
    where: { id: input.seasonId, ...organizerWhere(scope) },
    select: { id: true, organizerId: true },
  });
  if (!season || season.organizerId !== leagueSeries.organizerId) {
    throw new AppError(404, messages.error.season.notFound);
  }

  const cutoff = await resolveCutoffForSeriesSeason(
    leagueSeries.ageCategoryId,
    input.seasonId,
  );
  if (!cutoff)
    throw new AppError(400, messages.error.leagueEdition.cutoffMissing);

  const dup = await prisma.leagueEdition.findUnique({
    where: {
      seriesId_ageCategoryCutoffId: {
        seriesId: input.seriesId,
        ageCategoryCutoffId: cutoff.id,
      },
    },
    select: { id: true },
  });
  if (dup) throw new AppError(409, messages.error.leagueEdition.alreadyExists);

  const startDate = jalaliToGregorianOrNull(input.startDate);
  const endDate = jalaliToGregorianOrNull(input.endDate);
  assertDateOrder(startDate, endDate);

  const maxTeams = input.maxTeams ?? null;
  const minPlayersPerTeam = input.minPlayersPerTeam ?? null;
  const maxPlayersPerTeam = input.maxPlayersPerTeam ?? null;
  const capacityCheck = evaluateEditionCapacityLimits({
    maxTeams,
    activeTeams: 0,
    minPlayersPerTeam,
    maxPlayersPerTeam,
    maxCurrentTeamPlayers: 0,
  });
  if (!capacityCheck.allowed) throwCapacityDenial(capacityCheck.reason);

  try {
    const rosterDeadline = jalaliToGregorianOrNull(input.rosterDeadline);
    const created = await prisma.leagueEdition.create({
      data: {
        organizerId: leagueSeries.organizerId,
        seriesId: input.seriesId,
        ageCategoryCutoffId: cutoff.id,
        // No deadline or past deadline → INACTIVE; today/future deadline →
        // REGISTRATION. A fresh row can never be promotable, so no
        // lifecycle call is needed here.
        status: initialStatusForDeadline(rosterDeadline),
        startDate,
        endDate,
        rosterDeadline,
        description: input.description ?? null,
        maxTeams,
        registrationMode: input.registrationMode ?? "OPEN",
        minPlayersPerTeam,
        maxPlayersPerTeam,
      },
      include: leagueEditionInclude,
    });
    return (await toAdminResponses([created]))[0];
  } catch (err: any) {
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueEdition.alreadyExists);
    throw err;
  }
}

/** Next stored status when the deadline changes (clearing demotes to INACTIVE). */
function resolveNextStatusOnDeadlineChange(
  currentStatus: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED",
  newDeadline: Date | null,
): "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED" {
  if (!newDeadline && currentStatus === "REGISTRATION") return "INACTIVE";
  if (
    newDeadline &&
    currentStatus === "INACTIVE" &&
    initialStatusForDeadline(newDeadline) === "REGISTRATION"
  )
    return "REGISTRATION";
  return currentStatus;
}

async function updateLeagueEdition(
  editionId: number,
  input: UpdateLeagueEditionInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueEdition.findFirst({
    where: { id: editionId, ...organizerWhere(scope) },
    include: leagueEditionInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  const newStart =
    input.startDate !== undefined
      ? jalaliToGregorianOrNull(input.startDate)
      : existing.startDate;
  const newEnd =
    input.endDate !== undefined
      ? jalaliToGregorianOrNull(input.endDate)
      : existing.endDate;
  assertDateOrder(newStart, newEnd);

  const newDeadline =
    input.rosterDeadline !== undefined
      ? jalaliToGregorianOrNull(input.rosterDeadline)
      : existing.rosterDeadline;
  const newDescription =
    input.description !== undefined ? input.description : existing.description;
  const newMaxTeams =
    input.maxTeams !== undefined ? input.maxTeams : existing.maxTeams;
  const newRegistrationMode =
    input.registrationMode !== undefined
      ? input.registrationMode
      : existing.registrationMode;
  const newMinPlayers =
    input.minPlayersPerTeam !== undefined
      ? input.minPlayersPerTeam
      : existing.minPlayersPerTeam;
  const newMaxPlayers =
    input.maxPlayersPerTeam !== undefined
      ? input.maxPlayersPerTeam
      : existing.maxPlayersPerTeam;

  const startChanged = !sameDate(newStart, existing.startDate);
  const endChanged = !sameDate(newEnd, existing.endDate);
  const deadlineChanged = !sameDate(newDeadline, existing.rosterDeadline);
  const descChanged = newDescription !== existing.description;
  const maxTeamsChanged = newMaxTeams !== existing.maxTeams;
  const regModeChanged = newRegistrationMode !== existing.registrationMode;
  const minPlayersChanged = newMinPlayers !== existing.minPlayersPerTeam;
  const maxPlayersChanged = newMaxPlayers !== existing.maxPlayersPerTeam;

  if (
    !startChanged &&
    !endChanged &&
    !deadlineChanged &&
    !descChanged &&
    !maxTeamsChanged &&
    !regModeChanged &&
    !minPlayersChanged &&
    !maxPlayersChanged
  )
    return (await toAdminResponses([existing]))[0];

  try {
    const updated = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueEdition(tx, editionId);

      const freshExisting = await tx.leagueEdition.findFirst({
        where: { id: editionId, ...organizerWhere(scope) },
        select: {
          status: true,
          registrationMode: true,
        },
      });
      if (!freshExisting) {
        throw new AppError(404, messages.error.leagueEdition.notFound);
      }

      const [activeTeams, pendingRequestsCount] = await Promise.all([
        tx.leagueTeam.findMany({
          where: {
            leagueEditionId: editionId,
            status: "ACTIVE",
            team: { status: { not: "DELETED" } },
          },
          select: {
            _count: {
              select: {
                members: {
                  where: {
                    status: "ACTIVE",
                    role: "PLAYER",
                  },
                },
              },
            },
          },
        }),
        tx.leagueRegistrationRequest.count({
          where: {
            leagueEditionId: editionId,
            status: "PENDING",
            direction: "CLUB_REQUEST",
          },
        }),
      ]);

      const modeDecision = evaluateRegistrationModeChange({
        currentMode: freshExisting.registrationMode,
        nextMode: newRegistrationMode,
        pendingRequestsCount,
      });
      if (!modeDecision.allowed) {
        throw new AppError(409, messages.error.leagueEdition.hasPendingRequests);
      }

      const maxCurrentTeamPlayers = activeTeams.reduce(
        (max, t) => Math.max(max, t._count.members),
        0,
      );
      const capacityDecision = evaluateEditionCapacityLimits({
        maxTeams: newMaxTeams,
        activeTeams: activeTeams.length,
        minPlayersPerTeam: newMinPlayers,
        maxPlayersPerTeam: newMaxPlayers,
        maxCurrentTeamPlayers,
      });
      if (!capacityDecision.allowed) {
        throwCapacityDenial(capacityDecision.reason);
      }

      // Keep the stored status consistent with the deadline rule.
      const nextStatus = deadlineChanged
        ? resolveNextStatusOnDeadlineChange(freshExisting.status, newDeadline)
        : freshExisting.status;

      const row = await tx.leagueEdition.update({
        where: { id: editionId },
        data: {
          startDate: newStart,
          endDate: newEnd,
          rosterDeadline: newDeadline,
          description: newDescription,
          maxTeams: newMaxTeams,
          registrationMode: newRegistrationMode,
          minPlayersPerTeam: newMinPlayers,
          maxPlayersPerTeam: newMaxPlayers,
          status: nextStatus,
          ...(deadlineChanged ? { deadlineBlockedNotifiedAt: null } : {}),
        },
        include: leagueEditionInclude,
      });

      if (deadlineChanged) {
        await tx.leagueTeam.updateMany({
          where: { leagueEditionId: editionId },
          data: {
            reminder48hSentAt: null,
            reminder24hSentAt: null,
            deadlineIncompleteNotifiedAt: null,
          },
        });
      }

      return row;
    });
    // If the deadline moved to the past, promote once after the write.
    await advanceLeagueEditionIfExpired(updated.id).catch((err) =>
      lifecycleLogger.error(
        { err, editionId: updated.id },
        "advanceLeagueEditionIfExpired failed",
      ),
    );
    const fresh = await prisma.leagueEdition.findUnique({
      where: { id: editionId },
      include: leagueEditionInclude,
    });
    return (await toAdminResponses([fresh ?? updated]))[0];
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueEdition.notFound);
    throw err;
  }
}

async function deleteLeagueEdition(
  editionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueEdition.findFirst({
    where: { id: editionId, ...organizerWhere(scope) },
    select: { id: true, status: true },
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  const facts = await loadEditionLockFact(editionId);
  const decision = evaluateEditionDelete({
    status: existing.status,
    activeTeams: facts.activeTeams,
    gameCount: facts.gameCount,
    hasBracket: facts.hasBracket,
    pendingRequestsCount:
      facts.pendingRequestsCount + facts.pendingInvitesCount,
  });
  if (!decision.allowed)
    throw new AppError(409, DELETE_DENIAL_MESSAGES[decision.reason]);

  try {
    await prisma.$transaction([
      prisma.leagueRegistrationRequest.deleteMany({
        where: { leagueEditionId: editionId },
      }),
      prisma.groupTeam.deleteMany({
        where: { group: { leagueEditionId: editionId } },
      }),
      prisma.group.deleteMany({ where: { leagueEditionId: editionId } }),
      prisma.leagueTeamMember.deleteMany({
        where: { leagueTeam: { leagueEditionId: editionId } },
      }),
      prisma.leagueTeam.deleteMany({ where: { leagueEditionId: editionId } }),
      prisma.leagueEdition.delete({ where: { id: editionId } }),
    ]);
  } catch (err: any) {
    if (err?.code === "P2003")
      throw new AppError(409, messages.error.leagueEdition.hasDependents);
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueEdition.notFound);
    throw err;
  }
}

async function updateLeagueEditionStatus(
  editionId: number,
  status: LeagueStatusValue,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueEdition.findFirst({
    where: { id: editionId, ...organizerWhere(scope) },
    include: leagueEditionInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (existing.status === status)
    return (await toAdminResponses([existing]))[0];

  const facts = await loadEditionLockFact(editionId);
  const decision = evaluateEditionStatusChange({
    from: existing.status,
    to: status,
    gameCount: facts.gameCount,
    hasBracket: facts.hasBracket,
    rosterDeadline: existing.rosterDeadline,
    activeRequirement: evaluateActiveRequirements(
      facts.playerCountsPerTeam,
      existing.minPlayersPerTeam,
    ),
  });
  if (!decision.allowed) throwStatusDenial(decision.reason);
  try {
    const updated = await prisma.leagueEdition.update({
      where: { id: editionId },
      data: { status },
      include: leagueEditionInclude,
    });
    if (status !== "REGISTRATION") {
      await expireStaleLeagueRegistrationRequests(new Date(), {
        leagueEditionId: editionId,
      });
    }
    return (await toAdminResponses([updated]))[0];
  } catch (err: any) {
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueEdition.notFound);
    throw err;
  }
}

export default {
  listLeagueEditions,
  getLeagueEditionById,
  createLeagueEdition,
  updateLeagueEdition,
  deleteLeagueEdition,
  updateLeagueEditionStatus,
};
