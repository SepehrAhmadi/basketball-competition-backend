import { gregorianToJalali } from "../../../../utils/date.util.ts";
import type { Advisory } from "../../../../shared/advisory.ts";
import type { LeagueStatus } from "../../../../prisma/generated/prisma/enums.ts";
import type { SeriesLockCode } from "./league-series.rules.ts";

type SeriesRow = {
  id: number;
  name: string;
  ageCategoryId: number;
  createdAt: Date;
  updatedAt: Date;
  ageCategory: { id: number; name: string };
  _count: { editions: number };
};

/** Admin list/detail item: includes edition count and the delete lock. */
export function toAdminSeriesItem(
  row: SeriesRow,
  deleteLock: Advisory<SeriesLockCode> | null,
) {
  return {
    id: row.id,
    name: row.name,
    ageCategory: row.ageCategory,
    editionsCount: row._count.editions,
    deleteLock,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

type PublicSeriesRow = {
  id: number;
  name: string;
  ageCategory: { id: number; name: string };
};

/** Public item: series identity plus a summary of its visible editions. */
export function toPublicSeriesItem(
  row: PublicSeriesRow,
  extras: {
    editionsCount: number;
    latestEdition: {
      id: number;
      status: LeagueStatus;
      season: { id: number; name: string };
    } | null;
  },
) {
  return {
    id: row.id,
    name: row.name,
    ageCategory: row.ageCategory,
    editionsCount: extras.editionsCount,
    latestEdition: extras.latestEdition,
  };
}

export function mapLatestEdition(
  edition: {
    id: number;
    status: LeagueStatus;
    ageCategoryCutoff: { season: { id: number; name: string } };
  } | null,
) {
  if (!edition) return null;
  return {
    id: edition.id,
    status: edition.status,
    season: edition.ageCategoryCutoff.season,
  };
}

export function seriesDates(row: { createdAt: Date; updatedAt: Date }) {
  return { createdAt: row.createdAt, updatedAt: row.updatedAt };
}

export { gregorianToJalali };
