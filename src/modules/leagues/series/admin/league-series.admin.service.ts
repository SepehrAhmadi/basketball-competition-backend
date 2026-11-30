import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { toAdminSeriesItem } from "../lib/league-series.mapper.ts";
import { buildSeriesDeleteLock } from "../lib/league-series.advisories.ts";
import { evaluateSeriesDelete } from "../lib/league-series.rules.ts";

interface AdminLeagueSeriesListQuery {
  page: number;
  pageSize: number;
  search?: string;
  ageCategoryId?: number;
}

const seriesAdminInclude = {
  ageCategory: { select: { id: true, name: true } },
  _count: { select: { editions: true } },
} as const;

function mapSeries(row: Parameters<typeof toAdminSeriesItem>[0]) {
  const decision = evaluateSeriesDelete(row._count.editions);
  const lock = decision.allowed ? null : buildSeriesDeleteLock(decision.reason);
  return toAdminSeriesItem(row, lock);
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

  return {
    items: items.map(mapSeries),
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
  return mapSeries(leagueSeries);
}

async function createSeries(input: { name: string; ageCategoryId: number }) {
  const category = await prisma.ageCategory.findUnique({
    where: { id: input.ageCategoryId },
    select: { id: true },
  });
  if (!category)
    throw new AppError(404, messages.error.ageCategory.notFound);

  const dup = await prisma.leagueSeries.findUnique({
    where: {
      ageCategoryId_name: {
        ageCategoryId: input.ageCategoryId,
        name: input.name,
      },
    },
    select: { id: true },
  });
  if (dup) throw new AppError(409, messages.error.leagueSeries.nameExists);

  try {
    const created = await prisma.leagueSeries.create({
      data: { name: input.name, ageCategoryId: input.ageCategoryId },
      include: seriesAdminInclude,
    });
    return mapSeries(created);
  } catch (err: any) {
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueSeries.nameExists);
    throw err;
  }
}

async function updateSeries(seriesId: number, input: { name: string }) {
  const existing = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
    include: seriesAdminInclude,
  });
  if (!existing) throw new AppError(404, messages.error.leagueSeries.notFound);
  if (existing.name === input.name) return mapSeries(existing);

  const dup = await prisma.leagueSeries.findFirst({
    where: {
      ageCategoryId: existing.ageCategoryId,
      name: input.name,
      id: { not: seriesId },
    },
    select: { id: true },
  });
  if (dup) throw new AppError(409, messages.error.leagueSeries.nameExists);

  try {
    const updated = await prisma.leagueSeries.update({
      where: { id: seriesId },
      data: { name: input.name },
      include: seriesAdminInclude,
    });
    return mapSeries(updated);
  } catch (err: any) {
    if (err?.code === "P2002")
      throw new AppError(409, messages.error.leagueSeries.nameExists);
    if (err?.code === "P2025")
      throw new AppError(404, messages.error.leagueSeries.notFound);
    throw err;
  }
}

async function deleteSeries(seriesId: number) {
  const existing = await prisma.leagueSeries.findUnique({
    where: { id: seriesId },
    select: { id: true },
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
}

export default {
  listSeries,
  getSeriesById,
  createSeries,
  updateSeries,
  deleteSeries,
};
