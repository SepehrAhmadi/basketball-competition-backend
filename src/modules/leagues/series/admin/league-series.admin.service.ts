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

interface AdminLeagueSeriesListQuery {
  page: number;
  pageSize: number;
  search?: string;
  ageCategoryId?: number;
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

async function listSeries(query: AdminLeagueSeriesListQuery) {
  const where: Prisma.LeagueSeriesWhereInput = {};
  const search = query.search?.trim();
  if (search) where.name = { contains: search };
  if (query.ageCategoryId) where.ageCategoryId = query.ageCategoryId;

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

async function getSeriesById(seriesId: number) {
  const leagueSeries = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
    include: seriesAdminInclude,
  });
  if (!leagueSeries) throw new AppError(404, messages.error.leagueSeries.notFound);
  const openEditionCount = await prisma.leagueEdition.count({
    where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
  });
  return mapSeries(leagueSeries, openEditionCount);
}

async function createSeries(
  input: { name: string; ageCategoryId: number; removeLogo?: boolean },
  file?: Express.Multer.File,
) {
  const category = await prisma.ageCategory.findUnique({
    where: { id: input.ageCategoryId },
    select: { id: true },
  });
  if (!category) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(404, messages.error.ageCategory.notFound);
  }

  const dup = await prisma.leagueSeries.findUnique({
    where: {
      ageCategoryId_name: {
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
        ? { name: input.name, ageCategoryId: input.ageCategoryId, logoUrl }
        : { name: input.name, ageCategoryId: input.ageCategoryId },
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
  input: { name?: string; removeLogo?: boolean },
  file?: Express.Multer.File,
) {
  const existing = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
    include: seriesAdminInclude,
  });
  if (!existing) {
    if (file) removeFileIfExists(file.path);
    throw new AppError(404, messages.error.leagueSeries.notFound);
  }

  const {
    logoUrl: _ignoredLogoUrl,
    removeLogo,
    ...safeData
  } = input as {
    name?: string;
    removeLogo?: boolean;
    logoUrl?: unknown;
  };

  if (safeData.name !== undefined && safeData.name === existing.name) {
    const nameOnly = Object.keys(safeData).length === 1;
    if (nameOnly && !file && removeLogo !== true) {
      const openEditionCount = await prisma.leagueEdition.count({
        where: { seriesId, status: { in: ["REGISTRATION", "ACTIVE"] } },
      });
      return mapSeries(existing, openEditionCount);
    }
  }

  if (safeData.name !== undefined) {
    const dup = await prisma.leagueSeries.findFirst({
      where: {
        ageCategoryId: existing.ageCategoryId,
        name: safeData.name,
        id: { not: seriesId },
      },
      select: { id: true },
    });
    if (dup) {
      if (file) removeFileIfExists(file.path);
      throw new AppError(409, messages.error.leagueSeries.nameExists);
    }
  }

  const newLogoUrl = file ? `${SERIES_LOGO_URL_PREFIX}${file.filename}` : undefined;
  const shouldRemoveLogo = !file && removeLogo === true;

  let updated;
  try {
    updated = await prisma.leagueSeries.update({
      where: { id: seriesId },
      data:
        newLogoUrl !== undefined
          ? { ...safeData, logoUrl: newLogoUrl }
          : shouldRemoveLogo
            ? { ...safeData, logoUrl: null }
            : safeData,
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

async function deleteSeries(seriesId: number) {
  const existing = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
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

async function updateSeriesStatus(seriesId: number, status: "ACTIVE" | "INACTIVE") {
  const existing = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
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
