import type { Advisory } from "../../../../shared/advisory.ts";
import type { LeagueStatus } from "../../../../prisma/generated/prisma/enums.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type { SeriesLockCode } from "./league-series.rules.ts";
import type { MySeriesEntry } from "./league-series.my-list.ts";

type SeriesRow = {
  id: number;
  name: string;
  logoUrl: string | null;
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
    logoUrl: getPublicFileUrl(row.logoUrl, process.env.BASE_URL),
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
  logoUrl: string | null;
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
    logoUrl: getPublicFileUrl(row.logoUrl, process.env.BASE_URL),
    ageCategory: row.ageCategory,
    editionsCount: extras.editionsCount,
    latestEdition: extras.latestEdition,
  };
}

export function mapLatestEdition(
  leagueEdition: {
    id: number;
    status: LeagueStatus;
    ageCategoryCutoff: { season: { id: number; name: string } };
  } | null,
) {
  if (!leagueEdition) return null;
  return {
    id: leagueEdition.id,
    status: leagueEdition.status,
    season: leagueEdition.ageCategoryCutoff.season,
  };
}

export function toMySeriesItem(entry: MySeriesEntry) {
  return {
    series: {
      ...entry.series,
      logoUrl: getPublicFileUrl(entry.series.logoUrl, process.env.BASE_URL),
    },
    myRoles: entry.myRoles,
    myEditionsCount: entry.myEditionsCount,
    latestMyEdition: entry.latestMyEdition,
  };
}
