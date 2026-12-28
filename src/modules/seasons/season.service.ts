import prisma from "../../config/db.config.ts";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerWhere,
  resolveLegacyDefaultOrganizerId,
  type TenantScope,
} from "../../authz/tenant-scope.ts";
import {
  jalaliToGregorian,
  gregorianToJalali,
} from "../../utils/date.util.ts";
import type { Advisory } from "../../shared/advisory.ts";
import { buildSeasonUsageLock } from "./lib/season.advisories.ts";
import { evaluateSeasonDelete, evaluateSeasonStatusChange, type SeasonLockCode } from "./lib/season.rules.ts";
import { loadSeasonUsage, loadSeasonUsageMap } from "./lib/season.usage.ts";
import type { Prisma } from "../../prisma/generated/prisma/client.ts";

/** Convert a season's date fields from Gregorian (DB) to Jalali (response). */
function toJalaliResponse<T extends { startDate: Date; endDate: Date }>(
  season: T,
): Omit<T, "startDate" | "endDate"> & { startDate: string; endDate: string } {
  return {
    ...season,
    startDate: gregorianToJalali(season.startDate)!,
    endDate: gregorianToJalali(season.endDate)!,
  };
}

interface ListSeasonsQuery {
  page: number;
  pageSize: number;
  includeInactive?: boolean;
  status?: "ACTIVE" | "INACTIVE";
  isAdmin?: boolean;
}

function withUsage<T extends { isActive: boolean }>(season: T, inUse: boolean) {
  const deleteLock: Advisory<SeasonLockCode> | null = inUse
    ? buildSeasonUsageLock("IN_USE")
    : null;
  const statusLock: Advisory<SeasonLockCode> | null = season.isActive && inUse
    ? buildSeasonUsageLock("IN_USE")
    : null;
  return { ...season, inUse, deleteLock, statusLock };
}

async function listSeasons(
  { page, pageSize, includeInactive, status, isAdmin }: ListSeasonsQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const effectiveIsAdmin = scope.mode === "ORGANIZER" ? true : Boolean(isAdmin);
  let where: Prisma.SeasonWhereInput;
  if (!effectiveIsAdmin) {
    where = { isActive: true, organizer: { status: "ACTIVE" } };
  } else if (status === "ACTIVE") {
    where = { isActive: true };
  } else if (status === "INACTIVE") {
    where = { isActive: false };
  } else if (includeInactive === false) {
    where = { isActive: true };
  } else {
    // Admin/organizer default: return all seasons (both active and inactive).
    where = {};
  }
  if (scope.mode === "ORGANIZER") {
    where = { ...where, organizerId: scope.organizerId };
  }
  const [items, total] = await prisma.$transaction([
    prisma.season.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
    }),
    prisma.season.count({ where }),
  ]);
  const usage = effectiveIsAdmin
    ? await loadSeasonUsageMap(items.map((season) => season.id))
    : new Map<number, boolean>();

  return {
    items: items.map((season) =>
      toJalaliResponse(
        effectiveIsAdmin
          ? withUsage(season, usage.get(season.id) ?? false)
          : season,
      ),
    ),
    total,
    page,
    pageSize,
  };
}

async function getSeasonById(
  seasonId: number,
  canSeeInactive = false,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const effectiveCanSeeInactive =
    scope.mode === "ORGANIZER" ? true : canSeeInactive;
  const season = await prisma.season.findFirst({
    where: {
      id: seasonId,
      ...organizerWhere(scope),
      ...(!effectiveCanSeeInactive ? { organizer: { status: "ACTIVE" } } : {}),
    },
  });
  if (!season) throw new AppError(404, messages.error.season.notFound);
  if (!season.isActive && !effectiveCanSeeInactive)
    throw new AppError(404, messages.error.season.notFound);
  return toJalaliResponse(
    effectiveCanSeeInactive
      ? withUsage(season, await loadSeasonUsage(seasonId))
      : season,
  );
}

interface CreateSeasonInput {
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

async function createSeason(
  input: CreateSeasonInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  if (input.endDate < input.startDate) {
    throw new AppError(400, messages.error.season.endDateBeforeStartDate);
  }

  const organizerId =
    scope.mode === "ORGANIZER"
      ? scope.organizerId
      : await resolveLegacyDefaultOrganizerId();

  const season = await prisma.season.create({
    data: {
      organizerId,
      name: input.name,
      startDate: jalaliToGregorian(input.startDate),
      endDate: jalaliToGregorian(input.endDate),
      isActive: input.isActive,
    },
  });
  return toJalaliResponse(season);
}

interface UpdateSeasonInput {
  name?: string;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
}

async function updateSeason(
  seasonId: number,
  input: UpdateSeasonInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existingSeason = await prisma.season.findFirst({
    where: { id: seasonId, ...organizerWhere(scope) },
  });
  if (!existingSeason) throw new AppError(404, messages.error.season.notFound);

  const { startDate, endDate, ...rest } = input;
  const finalStartDate = startDate ?? gregorianToJalali(existingSeason.startDate)!;
  const finalEndDate = endDate ?? gregorianToJalali(existingSeason.endDate)!;

  if (finalEndDate < finalStartDate) {
    throw new AppError(400, messages.error.season.endDateBeforeStartDate);
  }

  if (existingSeason.isActive && input.isActive === false) {
    const decision = evaluateSeasonStatusChange({
      to: false,
      inUse: await loadSeasonUsage(seasonId),
    });
    if (!decision.allowed)
      throw new AppError(409, messages.error.season.inUse);
  }

  const updated = await prisma.season.update({
    where: { id: seasonId },
    data: {
      ...(rest.name !== undefined ? { name: rest.name } : {}),
      ...(rest.isActive !== undefined ? { isActive: rest.isActive } : {}),
      ...(startDate !== undefined
        ? { startDate: jalaliToGregorian(startDate) }
        : {}),
      ...(endDate !== undefined
        ? { endDate: jalaliToGregorian(endDate) }
        : {}),
    },
  });
  return toJalaliResponse(updated);
}

async function deleteSeason(
  seasonId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existingSeason = await prisma.season.findFirst({
    where: { id: seasonId, ...organizerWhere(scope) },
    select: { id: true },
  });
  if (!existingSeason) throw new AppError(404, messages.error.season.notFound);
  const decision = evaluateSeasonDelete({ inUse: await loadSeasonUsage(seasonId) });
  if (!decision.allowed) throw new AppError(409, messages.error.season.inUse);

  try {
    const deleted = await prisma.season.delete({ where: { id: seasonId } });
    return toJalaliResponse(deleted);
  } catch (err: any) {
    // Prisma/MySQL blocks the delete with a foreign-key error (P2003) whenever
    // anything still references this season — team rosters today, league/game
    // records later. Translating it here means this guard automatically covers
    // every future relation too, with no extra per-table checks to remember.
    if (err?.code === "P2003") {
      throw new AppError(409, messages.error.season.hasDependents);
    }
    throw err;
  }
}

// Used by the auto-deactivation cron job (not yet scheduled).
async function deactivateExpiredSeasons() {
  const expired = await prisma.season.findMany({
    where: {
      isActive: true,
      endDate: { lt: new Date() },
    },
    select: { id: true },
  });
  if (expired.length === 0) return 0;
  const usage = await loadSeasonUsageMap(expired.map((season) => season.id));
  const inUseIds = [...usage].filter(([, inUse]) => inUse).map(([seasonId]) => seasonId);
  const where: Prisma.SeasonWhereInput = {
    id: { in: expired.map((season) => season.id), ...(inUseIds.length ? { notIn: inUseIds } : {}) },
    isActive: true,
  };
  const result = await prisma.season.updateMany({ where, data: { isActive: false } });
  return result.count;
}

export default {
  listSeasons,
  getSeasonById,
  createSeason,
  updateSeason,
  deleteSeason,
  deactivateExpiredSeasons,
};
