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
  latestMyEdition: {
    id: number;
    status: string;
    season: { id: number; name: string };
  };
}

/** Newest first: later season start, then higher edition id. */
export function compareEditionsNewestFirst(
  a: { id: number; season: { startDate: Date } },
  b: { id: number; season: { startDate: Date } },
): number {
  const diff = b.season.startDate.getTime() - a.season.startDate.getTime();
  return diff !== 0 ? diff : b.id - a.id;
}

/** Groups qualifying editions by series and aggregates roles and latest edition. */
export function buildMySeriesEntries(
  editions: MyEditionRow[],
  rolesByEdition: ReadonlyMap<number, readonly LeagueRole[]>,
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
    for (const edition of group) {
      for (const role of rolesByEdition.get(edition.id) ?? []) roles.add(role);
    }

    return {
      entry: {
        series: latest.series,
        myRoles: LEAGUE_ROLE_ORDER.filter((role) => roles.has(role)),
        myEditionsCount: group.length,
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