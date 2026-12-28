import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import {
  jalaliToGregorianOrNull,
  gregorianToJalali,
  sameDate,
} from "../../../../utils/date.util.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerWhere,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

function cutoffScopeWhere(
  scope: TenantScope,
): Prisma.AgeCategoryCutoffWhereInput {
  return scope.mode === "ORGANIZER"
    ? { season: { organizerId: scope.organizerId } }
    : {};
}

type CutoffRow = {
  id: number;
  ageCategoryId: number;
  seasonId: number;
  minBirthDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  ageCategory: { id: number; name: string };
  season: { id: number; name: string };
  _count: { leagueEditions: number };
};

function toCutoffResponse(row: CutoffRow) {
  const lock: Advisory<"IN_USE"> | null =
    row._count.leagueEditions > 0
      ? makeAdvisory("IN_USE", "BLOCKER", messages.error.ageCategoryCutoff.inUse)
      : null;
  return {
    id: row.id,
    ageCategoryId: row.ageCategoryId,
    seasonId: row.seasonId,
    minBirthDate: gregorianToJalali(row.minBirthDate),
    ageCategory: row.ageCategory,
    season: row.season,
    lock,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const cutoffInclude = {
  ageCategory: { select: { id: true, name: true } },
  season: { select: { id: true, name: true } },
  _count: { select: { leagueEditions: true } },
} as const;

async function assertCutoffEditable(cutoffId: number) {
  const used = await prisma.leagueEdition.count({
    where: { ageCategoryCutoffId: cutoffId },
  });
  if (used > 0)
    throw new AppError(409, messages.error.ageCategoryCutoff.inUse);
}

interface ListCutoffsQuery {
  page: number;
  pageSize: number;
  ageCategoryId?: number;
  seasonId?: number;
}

async function listCutoffs(
  query: ListCutoffsQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const where: Prisma.AgeCategoryCutoffWhereInput = {
    ...cutoffScopeWhere(scope),
  };
  if (query.ageCategoryId) where.ageCategoryId = query.ageCategoryId;
  if (query.seasonId) where.seasonId = query.seasonId;

  const [items, total] = await prisma.$transaction([
    prisma.ageCategoryCutoff.findMany({
      where,
      orderBy: [{ seasonId: "desc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: cutoffInclude,
    }),
    prisma.ageCategoryCutoff.count({ where }),
  ]);

  return {
    items: items.map(toCutoffResponse),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getCutoffById(
  cutoffId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const cutoff = await prisma.ageCategoryCutoff.findFirst({
    where: { id: cutoffId, ...cutoffScopeWhere(scope) },
    include: cutoffInclude,
  });
  if (!cutoff) throw new AppError(404, messages.error.ageCategoryCutoff.notFound);
  return toCutoffResponse(cutoff);
}

async function createCutoff(
  input: {
    ageCategoryId: number;
    seasonId: number;
    minBirthDate?: string | null;
  },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const category = await prisma.ageCategory.findUnique({
    where: { id: input.ageCategoryId },
  });
  if (!category) throw new AppError(404, messages.error.ageCategory.notFound);

  const season = await prisma.season.findFirst({
    where: { id: input.seasonId, ...organizerWhere(scope) },
  });
  if (!season) throw new AppError(404, messages.error.season.notFound);

  try {
    const created = await prisma.ageCategoryCutoff.create({
      data: {
        ageCategoryId: input.ageCategoryId,
        seasonId: input.seasonId,
        minBirthDate: jalaliToGregorianOrNull(input.minBirthDate),
      },
      include: cutoffInclude,
    });
    return toCutoffResponse(created);
  } catch (err: any) {
    if (err?.code === "P2002") {
      throw new AppError(409, messages.error.ageCategoryCutoff.alreadyExists);
    }
    throw err;
  }
}

async function updateCutoff(
  cutoffId: number,
  input: { seasonId?: number; minBirthDate?: string | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.ageCategoryCutoff.findFirst({
    where: { id: cutoffId, ...cutoffScopeWhere(scope) },
    include: cutoffInclude,
  });
  if (!existing) throw new AppError(404, messages.error.ageCategoryCutoff.notFound);

  // Compare Date | null so "1390/1/1" matches "1390/01/01" and null matches null.
  const newDate =
    input.minBirthDate !== undefined
      ? jalaliToGregorianOrNull(input.minBirthDate)
      : undefined;
  const seasonChanged =
    input.seasonId !== undefined && input.seasonId !== existing.seasonId;
  const dateChanged =
    newDate !== undefined && !sameDate(newDate, existing.minBirthDate);
  // Skip the write when nothing changed so updatedAt stays untouched.
  if (!seasonChanged && !dateChanged) return toCutoffResponse(existing);

  // "In use" outranks "duplicate season" — check the lock first.
  await assertCutoffEditable(cutoffId);

  if (seasonChanged) {
    const season = await prisma.season.findFirst({
      where: { id: input.seasonId!, ...organizerWhere(scope) },
    });
    if (!season) throw new AppError(404, messages.error.season.notFound);
    const dup = await prisma.ageCategoryCutoff.findUnique({
      where: {
        ageCategoryId_seasonId: {
          ageCategoryId: existing.ageCategoryId,
          seasonId: input.seasonId!,
        },
      },
    });
    if (dup) throw new AppError(409, messages.error.ageCategoryCutoff.alreadyExists);
  }

  try {
    const updated = await prisma.ageCategoryCutoff.update({
      where: { id: cutoffId },
      data: {
        ...(seasonChanged && { seasonId: input.seasonId }),
        ...(dateChanged && { minBirthDate: newDate }),
      },
      include: cutoffInclude,
    });
    return toCutoffResponse(updated);
  } catch (err: any) {
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.ageCategoryCutoff.alreadyExists);
    if (err?.code === "P2003")
      throw new AppError(409, messages.error.ageCategoryCutoff.inUse);
    throw err;
  }
}

async function deleteCutoff(
  cutoffId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.ageCategoryCutoff.findFirst({
    where: { id: cutoffId, ...cutoffScopeWhere(scope) },
  });
  if (!existing) throw new AppError(404, messages.error.ageCategoryCutoff.notFound);

  await assertCutoffEditable(cutoffId);

  try {
    return await prisma.ageCategoryCutoff.delete({ where: { id: cutoffId } });
  } catch (err: any) {
    if (err?.code === "P2003") {
      throw new AppError(409, messages.error.ageCategoryCutoff.inUse);
    }
    if (err?.code === "P2025") {
      throw new AppError(404, messages.error.ageCategoryCutoff.notFound);
    }
    throw err;
  }
}

export default {
  listCutoffs,
  getCutoffById,
  createCutoff,
  updateCutoff,
  deleteCutoff,
};
