import prisma from "../../../../../config/db.config.ts";
import AppError from "../../../../../utils/appError.ts";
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
  assertRegistrationAllowed,
  checkActiveRequirements,
  initialStatusForDeadline,
} from "../../lib/league-edition.lifecycle.ts";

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
}

interface UpdateLeagueEditionInput {
  startDate?: string | null;
  endDate?: string | null;
  rosterDeadline?: string | null;
  description?: string | null;
}

function assertDateOrder(startDate: Date | null, endDate: Date | null) {
  if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
    throw new AppError(400, messages.error.leagueEdition.endDateBeforeStartDate);
  }
}

async function listLeagueEditions(query: AdminLeagueEditionListQuery) {
  // Reads use the stored status; promotion is owned by the background job.
  const where: Prisma.LeagueEditionWhereInput = {};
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
    items: items.map(toLeagueEditionResponse),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getLeagueEditionById(editionId: number) {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    include: leagueEditionInclude,
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  return toLeagueEditionResponse(leagueEdition);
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

async function createLeagueEdition(input: CreateLeagueEditionInput) {
  const leagueSeries = await prisma.leagueSeries.findUnique({
    where: { id: input.seriesId },
    select: { id: true, ageCategoryId: true },
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);

  const season = await prisma.season.findUnique({
    where: { id: input.seasonId },
    select: { id: true },
  });
  if (!season) throw new AppError(404, messages.error.season.notFound);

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

  try {
    const rosterDeadline = jalaliToGregorianOrNull(input.rosterDeadline);
    const created = await prisma.leagueEdition.create({
      data: {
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
      },
      include: leagueEditionInclude,
    });
    return toLeagueEditionResponse(created);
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
) {
  const existing = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    include: leagueEditionInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (existing.status === "FINISHED")
    throw new AppError(409, messages.error.leagueEdition.finishedLocked);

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

  const startChanged = !sameDate(newStart, existing.startDate);
  const endChanged = !sameDate(newEnd, existing.endDate);
  const deadlineChanged = !sameDate(newDeadline, existing.rosterDeadline);
  const descChanged = newDescription !== existing.description;

  if (!startChanged && !endChanged && !deadlineChanged && !descChanged)
    return toLeagueEditionResponse(existing);

  try {
    // Keep the stored status consistent with the deadline rule.
    const nextStatus = deadlineChanged
      ? resolveNextStatusOnDeadlineChange(existing.status, newDeadline)
      : existing.status;
    const updated = await prisma.leagueEdition.update({
      where: { id: editionId },
      data: {
        startDate: newStart,
        endDate: newEnd,
        rosterDeadline: newDeadline,
        description: newDescription,
        status: nextStatus,
      },
      include: leagueEditionInclude,
    });
    // If the deadline moved to the past, promote once after the write.
    await advanceLeagueEditionIfExpired(updated.id).catch((err) =>
      console.error("[league-lifecycle] advanceLeagueEditionIfExpired failed", err),
    );
    const fresh = await prisma.leagueEdition.findUnique({
      where: { id: editionId },
      include: leagueEditionInclude,
    });
    return toLeagueEditionResponse(fresh ?? updated);
  } catch (err: any) {
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueEdition.notFound);
    throw err;
  }
}

async function deleteLeagueEdition(editionId: number) {
  const existing = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (existing.status !== "INACTIVE" && existing.status !== "REGISTRATION")
    throw new AppError(409, messages.error.leagueEdition.deleteNotAllowed);

  const activeTeams = await prisma.leagueTeam.count({
    where: { leagueEditionId: editionId, status: "ACTIVE" },
  });
  if (activeTeams > 0)
    throw new AppError(409, messages.error.leagueEdition.hasTeams);
  const gameCount = await prisma.game.count({
    where: { leagueEditionId: editionId },
  });
  if (gameCount > 0)
    throw new AppError(409, messages.error.leagueEdition.hasGames);

  try {
    await prisma.$transaction([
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
  status: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED",
  canReopenFinished: boolean,
) {
  const existing = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    include: leagueEditionInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (existing.status === status) return toLeagueEditionResponse(existing);

  if (existing.status === "FINISHED" && !canReopenFinished)
    throw new AppError(403, messages.error.leagueEdition.statusChangeForbidden);

  // An edition with games can only move between ACTIVE and FINISHED.
  if (status === "REGISTRATION" || status === "INACTIVE") {
    const gameCount = await prisma.game.count({
      where: { leagueEditionId: editionId },
    });
    if (gameCount > 0)
      throw new AppError(409, messages.error.leagueEdition.hasGames);
  }

  // REGISTRATION requires a today-or-future deadline.
  if (status === "REGISTRATION") {
    assertRegistrationAllowed(existing.rosterDeadline);
  }

  if (status === "ACTIVE") {
    const check = await checkActiveRequirements(editionId);
    if (!check.ok) {
      throw new AppError(
        409,
        check.reason === "MIN_TEAMS"
          ? messages.error.leagueEdition.minTeamsRequired
          : messages.error.leagueEdition.teamWithoutPlayers,
      );
    }
  }

  try {
    const updated = await prisma.leagueEdition.update({
      where: { id: editionId },
      data: { status },
      include: leagueEditionInclude,
    });
    return toLeagueEditionResponse(updated);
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
