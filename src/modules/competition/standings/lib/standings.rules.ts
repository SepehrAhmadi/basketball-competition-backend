import type { GroupRoundType } from "../../../../prisma/generated/prisma/enums.ts";

export interface StandingsGame {
  homeLeagueTeamId: number;
  awayLeagueTeamId: number;
  homeScore: number;
  awayScore: number;
}

export interface StandingStats {
  played: number;
  won: number;
  lost: number;
  points: number;
  pointsFor: number;
  pointsAgainst: number;
  difference: number;
}

export interface RankedStanding extends StandingStats {
  leagueTeamId: number;
  rank: number;
}

export interface TiedRun {
  leagueTeamIds: number[];
  fromRank: number;
  toRank: number;
}

interface HeadToHead {
  points: number;
  difference: number;
  pointsFor: number;
}

type StandingEntry = [number, StandingStats];

function zeroStats(): StandingStats {
  return {
    played: 0,
    won: 0,
    lost: 0,
    points: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    difference: 0,
  };
}

function applyGame(
  stats: StandingStats,
  scored: number,
  conceded: number,
  tablePoints: number,
  isWinner: boolean,
): void {
  stats.played += 1;
  if (isWinner) stats.won += 1;
  else stats.lost += 1;
  stats.points += tablePoints;
  stats.pointsFor += scored;
  stats.pointsAgainst += conceded;
  stats.difference = stats.pointsFor - stats.pointsAgainst;
}

export function computeGroupStandings(input: {
  teamIds: number[];
  games: StandingsGame[];
  winPoints: number;
  lossPoints: number;
}): { rows: RankedStanding[]; unresolvedTies: TiedRun[]; gamesCounted: number } {
  const table = new Map<number, StandingStats>();
  for (const id of input.teamIds) table.set(id, zeroStats());

  const scored: StandingsGame[] = [];
  for (const game of input.games) {
    const home = table.get(game.homeLeagueTeamId);
    const away = table.get(game.awayLeagueTeamId);
    if (!home || !away) continue;
    if (game.homeScore === game.awayScore) continue;
    const homeWon = game.homeScore > game.awayScore;
    applyGame(
      home,
      game.homeScore,
      game.awayScore,
      homeWon ? input.winPoints : input.lossPoints,
      homeWon,
    );
    applyGame(
      away,
      game.awayScore,
      game.homeScore,
      homeWon ? input.lossPoints : input.winPoints,
      !homeWon,
    );
    scored.push(game);
  }

  const byPoints = partitionDesc(
    [...table.entries()],
    ([, stats]) => stats.points,
  );
  const rows: RankedStanding[] = [];
  const unresolvedTies: TiedRun[] = [];
  for (const block of byPoints) {
    resolveTiedBlock(
      block,
      scored,
      input.winPoints,
      input.lossPoints,
      rows,
      unresolvedTies,
    );
  }

  return { rows, unresolvedTies, gamesCounted: scored.length };
}

function headToHeadFor(
  blockIds: Set<number>,
  games: StandingsGame[],
  winPoints: number,
  lossPoints: number,
): Map<number, HeadToHead> {
  const result = new Map<number, HeadToHead>();
  for (const id of blockIds) {
    result.set(id, { points: 0, difference: 0, pointsFor: 0 });
  }
  for (const game of games) {
    if (!blockIds.has(game.homeLeagueTeamId)) continue;
    if (!blockIds.has(game.awayLeagueTeamId)) continue;
    if (game.homeScore === game.awayScore) continue;
    const homeWon = game.homeScore > game.awayScore;
    const home = result.get(game.homeLeagueTeamId);
    const away = result.get(game.awayLeagueTeamId);
    if (!home || !away) continue;
    home.points += homeWon ? winPoints : lossPoints;
    away.points += homeWon ? lossPoints : winPoints;
    home.difference += game.homeScore - game.awayScore;
    away.difference += game.awayScore - game.homeScore;
    home.pointsFor += game.homeScore;
    away.pointsFor += game.awayScore;
  }
  return result;
}

function partitionDesc(
  block: StandingEntry[],
  metric: (entry: StandingEntry) => number,
): StandingEntry[][] {
  if (block.length === 0) return [];
  const keyed = block
    .map((entry) => ({ entry, value: metric(entry) }))
    .sort((a, b) => b.value - a.value);
  const buckets: StandingEntry[][] = [];
  let currentValue = keyed[0].value;
  let currentBucket: StandingEntry[] = [keyed[0].entry];
  for (let i = 1; i < keyed.length; i += 1) {
    if (keyed[i].value === currentValue) {
      currentBucket.push(keyed[i].entry);
    } else {
      buckets.push(currentBucket);
      currentValue = keyed[i].value;
      currentBucket = [keyed[i].entry];
    }
  }
  buckets.push(currentBucket);
  return buckets;
}

// FIBA Appendix D.1.3 & D.1.4: apply head-to-head and overall criteria in order;
// whenever a criterion splits a block, restart from step 1 on each remaining sub-block.
function resolveTiedBlock(
  block: StandingEntry[],
  games: StandingsGame[],
  winPoints: number,
  lossPoints: number,
  rows: RankedStanding[],
  unresolvedTies: TiedRun[],
): void {
  if (block.length === 0) return;
  if (block.length === 1) {
    const [leagueTeamId, stats] = block[0];
    rows.push({ leagueTeamId, rank: rows.length + 1, ...stats });
    return;
  }

  const blockIds = new Set(block.map(([id]) => id));
  const h2h = headToHeadFor(blockIds, games, winPoints, lossPoints);
  const zeroH2h: HeadToHead = { points: 0, difference: 0, pointsFor: 0 };

  const criteria: ((entry: StandingEntry) => number)[] = [
    ([id]) => (h2h.get(id) ?? zeroH2h).points,
    ([id]) => (h2h.get(id) ?? zeroH2h).difference,
    ([id]) => (h2h.get(id) ?? zeroH2h).pointsFor,
    ([, stats]) => stats.difference,
    ([, stats]) => stats.pointsFor,
  ];

  for (const criterion of criteria) {
    const buckets = partitionDesc(block, criterion);
    if (buckets.length > 1) {
      for (const subBlock of buckets) {
        resolveTiedBlock(
          subBlock,
          games,
          winPoints,
          lossPoints,
          rows,
          unresolvedTies,
        );
      }
      return;
    }
  }

  const ordered = [...block].sort(([aId], [bId]) => aId - bId);
  const fromRank = rows.length + 1;
  for (const [leagueTeamId, stats] of ordered) {
    rows.push({ leagueTeamId, rank: rows.length + 1, ...stats });
  }
  if (ordered.some(([, stats]) => stats.played > 0)) {
    unresolvedTies.push({
      leagueTeamIds: ordered.map(([id]) => id),
      fromRank,
      toRank: rows.length,
    });
  }
}

export function expectedGroupGames(
  teamsCount: number,
  roundType: GroupRoundType | null,
): number {
  if (teamsCount < 2) return 0;
  const single = (teamsCount * (teamsCount - 1)) / 2;
  return roundType === "DOUBLE_ROUND" ? single * 2 : single;
}

export function isGroupComplete(
  teamsCount: number,
  roundType: GroupRoundType | null,
  finishedGamesCount: number,
): boolean {
  return (
    teamsCount >= 2 &&
    finishedGamesCount >= expectedGroupGames(teamsCount, roundType)
  );
}
