import type { Advisory } from "../../../../shared/advisory.ts";
import type { LeagueStatus } from "../../../../prisma/generated/prisma/enums.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type { SeriesLockCode, SeriesStatusLockCode } from "./league-series.rules.ts";
import type { MySeriesEntry } from "./league-series.my-list.ts";

type SeriesRow = {
  id: number;
  name: string;
  logoUrl: string | null;
  ageCategoryId: number;
  createdAt: Date;
  updatedAt: Date;
  status: "ACTIVE" | "INACTIVE";
  ageCategory: { id: number; name: string };
  _count: { editions: number };
};

/** Admin list/detail item: includes edition count and the delete lock. */
export function toAdminSeriesItem(
  row: SeriesRow,
  deleteLock: Advisory<SeriesLockCode> | null,
  statusLock: Advisory<SeriesStatusLockCode> | null,
) {
  return {
    id: row.id,
    name: row.name,
    logoUrl: getPublicFileUrl(row.logoUrl, process.env.BASE_URL),
    ageCategory: row.ageCategory,
    editionsCount: row._count.editions,
    status: row.status,
    deleteLock,
    statusLock,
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
    latestSeason: { id: number; name: string } | null;
    latestSeasonEdition: {
      id: number;
      status: LeagueStatus;
      teamsCount: number;
      rosterDeadline: string | null;
      startDate: string | null;
      endDate: string | null;
    } | null;
    defaultEdition: {
      id: number;
      status: LeagueStatus;
      season: { id: number; name: string };
    } | null;
    seasons?: {
      season: { id: number; name: string; startDate: string };
      edition: {
        id: number;
        status: LeagueStatus;
        teamsCount: number;
      } | null;
    }[];
  },
) {
  return {
    id: row.id,
    name: row.name,
    logoUrl: getPublicFileUrl(row.logoUrl, process.env.BASE_URL),
    ageCategory: row.ageCategory,
    editionsCount: extras.editionsCount,
    latestSeason: extras.latestSeason,
    latestSeasonEdition: extras.latestSeasonEdition,
    defaultEdition: extras.defaultEdition,
    ...(extras.seasons ? { seasons: extras.seasons } : {}),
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
    pendingRequestsCount: entry.pendingRequestsCount,
    hasPendingRegistration: entry.hasPendingRegistration,
    latestMyEdition: entry.latestMyEdition,
  };
}
