import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import {
  removeFileIfExists,
  uploadUrlToPath,
} from "../../../../utils/files.ts";
import { toAdminSeriesItem } from "../lib/league-series.mapper.ts";
import { buildSeriesDeleteLock, buildSeriesStatusLock } from "../lib/league-series.advisories.ts";
import { evaluateSeriesDelete, evaluateSeriesStatusChange } from "../lib/league-series.rules.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerWhere,
  resolveLegacyDefaultOrganizerId,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

interface AdminLeagueSeriesListQuery {
  page: number;
  pageSize: number;
  search?: string;
  ageCategoryId?: number;
  status?: "ACTIVE" | "INACTIVE";
}

const SERIES_LOGO_URL_PREFIX = "/uploads/league-series/";

const seriesAdminInclude = {
  ageCategory: { select: { id: true, name: true } },
  _count: { select: { editions: true } },
} as const;

function seriesLogoUrlToPath(logoUrl: string | null | undefined): string | null {
  return uploadUrlToPath(logoUrl, SERIES_LOGO_URL_PREFIX, "league-series");
}

function mapSeries(
  row: Parameters<typeof toAdminSeriesItem>[0],
  openEditionCount: number,
) {
  const decision = evaluateSeriesDelete(row._count.editions);
  const lock = decision.allowed ? null : buildSeriesDeleteLock(decision.reason);
  const statusDecision = row.status === "INACTIVE"
    ? { allowed: true as const }
    : evaluateSeriesStatusChange({
        to: "INACTIVE",
        openEditionCount,
      });
  const statusLock = statusDecision.allowed
    ? null
    : buildSeriesStatusLock(statusDecision.reason);
  return toAdminSeriesItem(row, lock, statusLock);
}

async function listSeries(
  query: AdminLeagueSeriesListQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const where: Prisma.LeagueSeriesWhereInput = { ...organizerWhere(scope) };
  const search = query.search?.trim();
  if (search) where.name = { contains: search };
  if (query.ageCategoryId) where.ageCategoryId = query.ageCategoryId;
  if (query.status) where.status = query.status;

  const [items, total] = await prisma.$transaction([
    prisma.leagueSeries.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: seriesAdminInclude,
    }),
    prisma.leagueSeries.count({ where }),
  ]);

  const openEditionCounts = items.length
    ? await prisma.leagueEdition.groupBy({
        by: ["seriesId"],
        where: {
          seriesId: { in: items.map((item) => item.id) },
          status: { in: ["REGISTRATION", "ACTIVE"] },
        },
        _count: { _all: true },
      })
    : [];
  const openCountBySeries = new Map(
    openEditionCounts.map((row) => [row.seriesId, row._count._all]),
  );

  return {
    items: items.map((item) => mapSeries(item, openCountBySeries.get(item.id) ?? 0)),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getSeriesById(
  seriesId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueSeries = await prisma.leagueSeries.findFirst({
    where: { id: seriesId, ...organizerWhere(scope) },
    include: seriesAdminInclude,
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);
  const openEditionCount = await prisma.leagueEdition.count({
    where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
  });
  return mapSeries(leagueSeries, openEditionCount);
}

async function createSeries(
  input: { name: string; ageCategoryId: number },
  file?: Express.Multer.File,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const category = await prisma.ageCategory.findUnique({
    where: { id: input.ageCategoryId },
    select: { id: true },
  });
  if (!category) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(404, messages.error.ageCategory.notFound);
  }

  let organizerId: number;
  try {
    organizerId =
      scope.mode === "ORGANIZER"
        ? scope.organizerId
        : await resolveLegacyDefaultOrganizerId();
  } catch (err) {
    if (file) removeFileIfExists(file.path);
    throw err;
  }

  const dup = await prisma.leagueSeries.findUnique({
    where: {
      organizerId_ageCategoryId_name: {
        organizerId,
        ageCategoryId: input.ageCategoryId,
        name: input.name,
      },
    },
    select: { id: true },
  });
  if (dup) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(409, messages.error.leagueSeries.nameExists);
  }

  const logoUrl = file ? `${SERIES_LOGO_URL_PREFIX}${file.filename}` : undefined;

  try {
    const created = await prisma.leagueSeries.create({
      data: logoUrl
        ? {
            organizerId,
            name: input.name,
            ageCategoryId: input.ageCategoryId,
            logoUrl,
          }
        : { organizerId, name: input.name, ageCategoryId: input.ageCategoryId },
      include: seriesAdminInclude,
    });
    return mapSeries(created, 0);
  } catch (err: any) {
    if (file) removeFileIfExists(file.path);
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueSeries.nameExists);
    throw err;
  }
}

async function updateSeries(
  seriesId: number,
  input: { name: string; removeLogo?: boolean },
  file?: Express.Multer.File,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueSeries.findFirst({
    where: { id: seriesId, ...organizerWhere(scope) },
    include: seriesAdminInclude,
  });
  if (!existing) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(404, messages.error.leagueSeries.notFound);
  }

  const { name, removeLogo } = input;

  if (name === existing.name && !file && removeLogo !== true) {
    const openEditionCount = await prisma.leagueEdition.count({
      where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
    });
    return mapSeries(existing, openEditionCount);
  }

  const dup = await prisma.leagueSeries.findFirst({
    where: {
      organizerId: existing.organizerId,
      ageCategoryId: existing.ageCategoryId,
      name,
      id: { not: seriesId },
    },
    select: { id: true },
  });
  if (dup) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(409, messages.error.leagueSeries.nameExists);
  }

  const newLogoUrl = file ? `${SERIES_LOGO_URL_PREFIX}${file.filename}` : undefined;
  const shouldRemoveLogo = !file && removeLogo === true;

  let updated;
  try {
    updated = await prisma.leagueSeries.update({
      where: { id: seriesId },
      data:
        newLogoUrl !== undefined
          ? { name, logoUrl: newLogoUrl }
          : shouldRemoveLogo
            ? { name, logoUrl: null }
            : { name },
      include: seriesAdminInclude,
    });
  } catch (err: any) {
    if (file) removeFileIfExists(file.path);
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueSeries.nameExists);
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueSeries.notFound);
    throw err;
  }

  if ((file || shouldRemoveLogo) && existing.logoUrl) {
    const oldPath = seriesLogoUrlToPath(existing.logoUrl);
    if (oldPath && oldPath !== file?.path) removeFileIfExists(oldPath);
  }

  const openEditionCount = await prisma.leagueEdition.count({
    where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
  });
  return mapSeries(updated, openEditionCount);
}

async function deleteSeries(
  seriesId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueSeries.findFirst({
    where: { id: seriesId, ...organizerWhere(scope) },
    select: { id: true, logoUrl: true },
  });
  if (!existing) throw new AppError(404, messages.error.leagueSeries.notFound);

  const editionsCount = await prisma.leagueEdition.count({
    where: { seriesId },
  });
  const decision = evaluateSeriesDelete(editionsCount);
  if (!decision.allowed)
    throw new AppError(409, messages.error.leagueSeries.hasEditions);

  try {
    await prisma.leagueSeries.delete({ where: { id: seriesId } });
  } catch (err: any) {
    if (err?.code === "P2003")
      throw new AppError(409, messages.error.leagueSeries.hasEditions);
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueSeries.notFound);
    throw err;
  }

  removeFileIfExists(seriesLogoUrlToPath(existing.logoUrl));
}

async function updateSeriesStatus(
  seriesId: number,
  status: "ACTIVE" | "INACTIVE",
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const existing = await prisma.leagueSeries.findFirst({
    where: { id: seriesId, ...organizerWhere(scope) },
    include: seriesAdminInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueSeries.notFound);
  const openEditionCount = await prisma.leagueEdition.count({
    where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
  });
  if (existing.status === status) return mapSeries(existing, openEditionCount);

  const decision = evaluateSeriesStatusChange({
    to: status,
    openEditionCount,
  });
  if (!decision.allowed)
    throw new AppError(409, messages.error.leagueSeries.hasOpenEdition);

  const updated = await prisma.leagueSeries.update({
    where: { id: seriesId },
    data: { status },
    include: seriesAdminInclude,
  });
  return mapSeries(updated, openEditionCount);
}

export default {
  listSeries,
  getSeriesById,
  createSeries,
  updateSeries,
  deleteSeries,
  updateSeriesStatus,
};
