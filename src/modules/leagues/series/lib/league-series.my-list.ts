import {
  LEAGUE_ROLE_ORDER,
  type LeagueRole,
} from "../../editions/lib/league-edition.types.ts";

export interface MyEditionRow {
  id: number;
  seriesId: number;
  status: string;
  series: {
    id: number;
    name: string;
    logoUrl: string | null;
    ageCategory: { id: number; name: string };
  };
  season: { id: number; name: string; startDate: Date };
}

export interface MySeriesEntry {
  series: MyEditionRow["series"];
  myRoles: LeagueRole[];
  myEditionsCount: number;
  pendingRequestsCount: number;
  hasPendingRegistration: boolean;
  latestMyEdition: {
    id: number;
    status: string;
    season: { id: number; name: string };
  };
}

function statusSortRank(status: string): number {
  return status === "FINISHED" ? 1 : 0;
}

/** Newest first, prioritizing active/registration editions above finished ones. */
export function compareEditionsNewestFirst(
  a: { id: number; status?: string; season: { startDate: Date } },
  b: { id: number; status?: string; season: { startDate: Date } },
): number {
  const rankDiff =
    statusSortRank(a.status ?? "ACTIVE") - statusSortRank(b.status ?? "ACTIVE");
  if (rankDiff !== 0) return rankDiff;
  const diff = b.season.startDate.getTime() - a.season.startDate.getTime();
  return diff !== 0 ? diff : b.id - a.id;
}

/** Groups qualifying editions by series and aggregates roles, pending count, and latest edition. */
export function buildMySeriesEntries(
  editions: MyEditionRow[],
  aggregatesByEdition: ReadonlyMap<
    number,
    { roles: readonly LeagueRole[]; pendingRequestsCount: number }
  >,
): MySeriesEntry[] {
  const bySeries = new Map<number, MyEditionRow[]>();
  for (const edition of editions) {
    const list = bySeries.get(edition.seriesId);
    if (list) list.push(edition);
    else bySeries.set(edition.seriesId, [edition]);
  }

  const built = [...bySeries.values()].map((group) => {
    const sorted = [...group].sort(compareEditionsNewestFirst);
    const latest = sorted[0];
    const roles = new Set<LeagueRole>();
    let pendingRequestsCount = 0;
    for (const edition of group) {
      const agg = aggregatesByEdition.get(edition.id);
      if (!agg) continue;
      for (const role of agg.roles) roles.add(role);
      pendingRequestsCount += agg.pendingRequestsCount;
    }

    return {
      entry: {
        series: latest.series,
        myRoles: LEAGUE_ROLE_ORDER.filter((role) => roles.has(role)),
        myEditionsCount: group.length,
        pendingRequestsCount,
        hasPendingRegistration: pendingRequestsCount > 0,
        latestMyEdition: {
          id: latest.id,
          status: latest.status,
          season: { id: latest.season.id, name: latest.season.name },
        },
      },
      latest,
    };
  });

  built.sort(
    (a, b) =>
      compareEditionsNewestFirst(a.latest, b.latest) ||
      b.entry.series.id - a.entry.series.id,
  );

  return built.map(({ entry }) => entry);
}