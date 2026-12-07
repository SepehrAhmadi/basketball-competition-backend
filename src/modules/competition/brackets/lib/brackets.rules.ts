import {
  BracketSlot,
  BracketStatus,
  type LeagueFormat,
  type LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import { isGroupedFormat } from "../../format/lib/format.rules.ts";
import type { RankedStanding } from "../../standings/lib/standings.rules.ts";

export const ALLOWED_BEST_OF = [1, 3, 5, 7] as const;
export type BestOfValue = (typeof ALLOWED_BEST_OF)[number];

export const BRACKET_STATUS_VALUES = Object.values(BracketStatus) as [
  BracketStatus,
  ...BracketStatus[],
];

export const BRACKET_SLOT_VALUES = Object.values(BracketSlot) as [
  BracketSlot,
  ...BracketSlot[],
];

export function isValidBestOf(value: number): value is BestOfValue {
  return value === 1 || value === 3 || value === 5 || value === 7;
}

export function nextPowerOfTwo(n: number): number {
  let size = 1;
  while (size < n) size *= 2;
  return size;
}

export function totalRoundsForSize(size: number): number {
  return Math.round(Math.log2(size));
}

/**
 * Standard tournament bracket seed order of length `size` (power of 2 >= 2),
 * paired adjacently as (0,1), (2,3), ... so seeds 1 & 2 can meet only in the
 * final and seeds 1..4 only in the semifinals.
 */
export function standardBracketOrder(size: number): number[] {
  if (size <= 2) return [1, 2];
  const prev = standardBracketOrder(size / 2);
  const result: number[] = [];
  for (const seed of prev) {
    result.push(seed, size + 1 - seed);
  }
  return result;
}

export interface GroupQualifierSource {
  groupId: number;
  groupName: string;
  qualifiers: number;
  rows: RankedStanding[];
}

export interface ComputedSeed {
  seed: number;
  leagueTeamId: number;
  groupId: number;
  groupName: string;
  rankInGroup: number;
  played: number;
  won: number;
  lost: number;
  points: number;
  pointsFor: number;
  pointsAgainst: number;
  difference: number;
  avgPoints: number;
  avgDifference: number;
  avgPointsFor: number;
}

function compareRatioDesc(
  numA: number,
  denA: number,
  numB: number,
  denB: number,
): number {
  const effectiveNumA = denA === 0 ? 0 : numA;
  const effectiveDenA = denA === 0 ? 1 : denA;
  const effectiveNumB = denB === 0 ? 0 : numB;
  const effectiveDenB = denB === 0 ? 1 : denB;
  const left = effectiveNumA * effectiveDenB;
  const right = effectiveNumB * effectiveDenA;
  return right - left;
}

function avgStat(value: number, played: number): number {
  if (played <= 0) return 0;
  return Number((value / played).toFixed(2));
}

/**
 * Collects top `qualifiers` teams from every group and ranks them across
 * groups into seeds 1..N using per-game averages so unequal group sizes
 * remain fair.
 */
export function computeBracketSeeds(
  groups: GroupQualifierSource[],
): ComputedSeed[] {
  const collected: Array<{
    groupId: number;
    groupName: string;
    row: RankedStanding;
  }> = [];

  for (const group of groups) {
    if (group.qualifiers <= 0) continue;
    const sorted = [...group.rows].sort((a, b) => a.rank - b.rank);
    for (const row of sorted) {
      if (row.rank <= group.qualifiers) {
        collected.push({
          groupId: group.groupId,
          groupName: group.groupName,
          row,
        });
      }
    }
  }

  collected.sort((a, b) => {
    if (a.row.rank !== b.row.rank) return a.row.rank - b.row.rank;
    const byPoints = compareRatioDesc(
      a.row.points,
      a.row.played,
      b.row.points,
      b.row.played,
    );
    if (byPoints !== 0) return byPoints;
    const byDiff = compareRatioDesc(
      a.row.difference,
      a.row.played,
      b.row.difference,
      b.row.played,
    );
    if (byDiff !== 0) return byDiff;
    const byFor = compareRatioDesc(
      a.row.pointsFor,
      a.row.played,
      b.row.pointsFor,
      b.row.played,
    );
    if (byFor !== 0) return byFor;
    return a.row.leagueTeamId - b.row.leagueTeamId;
  });

  return collected.map((entry, index) => ({
    seed: index + 1,
    leagueTeamId: entry.row.leagueTeamId,
    groupId: entry.groupId,
    groupName: entry.groupName,
    rankInGroup: entry.row.rank,
    played: entry.row.played,
    won: entry.row.won,
    lost: entry.row.lost,
    points: entry.row.points,
    pointsFor: entry.row.pointsFor,
    pointsAgainst: entry.row.pointsAgainst,
    difference: entry.row.difference,
    avgPoints: avgStat(entry.row.points, entry.row.played),
    avgDifference: avgStat(entry.row.difference, entry.row.played),
    avgPointsFor: avgStat(entry.row.pointsFor, entry.row.played),
  }));
}

export interface BracketSeedInput {
  leagueTeamId: number;
  seed: number;
  groupId?: number | null;
}

export interface PlannedSeriesNode {
  roundNumber: number;
  slot: number;
  teamALeagueTeamId: number | null;
  teamBLeagueTeamId: number | null;
  teamASeed: number | null;
  teamBSeed: number | null;
  nextRound: number | null;
  nextSlot: number | null;
  feedsIntoSlot: BracketSlot | null;
}

export interface SameGroupMatchup {
  roundNumber: number;
  slot: number;
}

export interface PlannedBracketStructure {
  size: number;
  totalRounds: number;
  byeCount: number;
  firstRoundSeriesCount: number;
  rounds: { roundNumber: number; bestOf: BestOfValue }[];
  seriesNodes: PlannedSeriesNode[];
  sameGroupMatchups: SameGroupMatchup[];
}

interface R1Pair {
  slot: number;
  teamA: BracketSeedInput;
  teamB: BracketSeedInput;
}

function isSameGroup(a: BracketSeedInput, b: BracketSeedInput): boolean {
  return a.groupId != null && b.groupId != null && a.groupId === b.groupId;
}

/**
 * Best-effort separation of same-group opponents in Round 1 real pairs without
 * touching Bye entries. Picks the swap candidate with minimal seed delta.
 */
function separateSameGroupPairs(pairs: R1Pair[]): void {
  for (let i = 0; i < pairs.length; i += 1) {
    const current = pairs[i];
    if (!isSameGroup(current.teamA, current.teamB)) continue;

    let bestIndex = -1;
    let bestDelta = Number.POSITIVE_INFINITY;
    for (let j = 0; j < pairs.length; j += 1) {
      if (i === j) continue;
      const other = pairs[j];
      if (isSameGroup(current.teamA, other.teamB)) continue;
      if (isSameGroup(other.teamA, current.teamB)) continue;
      const delta = Math.abs(current.teamB.seed - other.teamB.seed);
      if (delta < bestDelta) {
        bestDelta = delta;
        bestIndex = j;
      }
    }

    if (bestIndex !== -1) {
      const temp = current.teamB;
      current.teamB = pairs[bestIndex].teamB;
      pairs[bestIndex].teamB = temp;
    }
  }
}

export function buildBracketStructure(
  entries: BracketSeedInput[],
  roundBestOf: Record<number, BestOfValue> = {},
): PlannedBracketStructure {
  if (entries.length < 2) {
    throw new Error("At least 2 teams are required to build a bracket");
  }

  const ordered = [...entries].sort((a, b) => a.seed - b.seed);
  const bySeed = new Map(ordered.map((e) => [e.seed, e]));
  const totalTeams = ordered.length;
  const size = nextPowerOfTwo(totalTeams);
  const totalRounds = totalRoundsForSize(size);
  const byeCount = size - totalTeams;
  const firstRoundSeriesCount = totalTeams - size / 2;

  const order = standardBracketOrder(size);
  const r1SlotsCount = size / 2;
  const r1RealPairs: R1Pair[] = [];
  const byePlacements = new Map<string, BracketSeedInput>();

  for (let r1Slot = 1; r1Slot <= r1SlotsCount; r1Slot += 1) {
    const seedA = order[(r1Slot - 1) * 2];
    const seedB = order[(r1Slot - 1) * 2 + 1];
    const entryA = bySeed.get(seedA) ?? null;
    const entryB = bySeed.get(seedB) ?? null;

    if (entryA && entryB) {
      r1RealPairs.push({ slot: r1Slot, teamA: entryA, teamB: entryB });
    } else {
      const survivor = entryA ?? entryB;
      if (survivor && totalRounds >= 2) {
        const nextSlot = Math.ceil(r1Slot / 2);
        const targetSide: BracketSlot = r1Slot % 2 === 1 ? "A" : "B";
        byePlacements.set(`2:${nextSlot}:${targetSide}`, survivor);
      }
    }
  }

  separateSameGroupPairs(r1RealPairs);

  const sameGroupMatchups: SameGroupMatchup[] = [];
  const seriesNodes: PlannedSeriesNode[] = [];

  for (const pair of r1RealPairs) {
    if (isSameGroup(pair.teamA, pair.teamB)) {
      sameGroupMatchups.push({ roundNumber: 1, slot: pair.slot });
    }
    const hasNext = totalRounds >= 2;
    seriesNodes.push({
      roundNumber: 1,
      slot: pair.slot,
      teamALeagueTeamId: pair.teamA.leagueTeamId,
      teamBLeagueTeamId: pair.teamB.leagueTeamId,
      teamASeed: pair.teamA.seed,
      teamBSeed: pair.teamB.seed,
      nextRound: hasNext ? 2 : null,
      nextSlot: hasNext ? Math.ceil(pair.slot / 2) : null,
      feedsIntoSlot: hasNext ? (pair.slot % 2 === 1 ? "A" : "B") : null,
    });
  }

  for (let round = 2; round <= totalRounds; round += 1) {
    const slotsInRound = size / 2 ** round;
    const hasNext = round < totalRounds;
    for (let slot = 1; slot <= slotsInRound; slot += 1) {
      const byeA = byePlacements.get(`${round}:${slot}:A`) ?? null;
      const byeB = byePlacements.get(`${round}:${slot}:B`) ?? null;
      seriesNodes.push({
        roundNumber: round,
        slot,
        teamALeagueTeamId: byeA ? byeA.leagueTeamId : null,
        teamBLeagueTeamId: byeB ? byeB.leagueTeamId : null,
        teamASeed: byeA ? byeA.seed : null,
        teamBSeed: byeB ? byeB.seed : null,
        nextRound: hasNext ? round + 1 : null,
        nextSlot: hasNext ? Math.ceil(slot / 2) : null,
        feedsIntoSlot: hasNext ? (slot % 2 === 1 ? "A" : "B") : null,
      });
    }
  }

  const rounds: { roundNumber: number; bestOf: BestOfValue }[] = [];
  for (let round = 1; round <= totalRounds; round += 1) {
    rounds.push({
      roundNumber: round,
      bestOf: roundBestOf[round] ?? 1,
    });
  }

  return {
    size,
    totalRounds,
    byeCount,
    firstRoundSeriesCount,
    rounds,
    seriesNodes,
    sameGroupMatchups,
  };
}

export interface SeriesOutcomeGame {
  homeLeagueTeamId: number;
  awayLeagueTeamId: number;
  homeScore: number;
  awayScore: number;
}

export function evaluateSeriesOutcome(input: {
  bestOf: number;
  teamALeagueTeamId: number | null;
  teamBLeagueTeamId: number | null;
  finishedGames: SeriesOutcomeGame[];
}): {
  winsA: number;
  winsB: number;
  winsNeeded: number;
  winnerLeagueTeamId: number | null;
} {
  const winsNeeded = Math.ceil(input.bestOf / 2);
  let winsA = 0;
  let winsB = 0;

  for (const game of input.finishedGames) {
    if (game.homeScore === game.awayScore) continue;
    const gameWinner =
      game.homeScore > game.awayScore
        ? game.homeLeagueTeamId
        : game.awayLeagueTeamId;
    if (
      input.teamALeagueTeamId !== null &&
      gameWinner === input.teamALeagueTeamId
    ) {
      winsA += 1;
    } else if (
      input.teamBLeagueTeamId !== null &&
      gameWinner === input.teamBLeagueTeamId
    ) {
      winsB += 1;
    }
  }

  let winnerLeagueTeamId: number | null = null;
  if (input.teamALeagueTeamId !== null && winsA >= winsNeeded) {
    winnerLeagueTeamId = input.teamALeagueTeamId;
  } else if (input.teamBLeagueTeamId !== null && winsB >= winsNeeded) {
    winnerLeagueTeamId = input.teamBLeagueTeamId;
  }

  return { winsA, winsB, winsNeeded, winnerLeagueTeamId };
}

export type DerivedSeriesStatus = "PENDING" | "READY" | "IN_PROGRESS" | "FINISHED";

export function deriveSeriesStatus(input: {
  teamALeagueTeamId: number | null;
  teamBLeagueTeamId: number | null;
  winnerLeagueTeamId: number | null;
  nonCanceledGamesCount: number;
  hasLiveOrFinishedGame: boolean;
}): DerivedSeriesStatus {
  if (input.winnerLeagueTeamId !== null) return "FINISHED";
  if (input.teamALeagueTeamId === null || input.teamBLeagueTeamId === null)
    return "PENDING";
  if (input.hasLiveOrFinishedGame) return "IN_PROGRESS";
  return "READY";
}

export type BracketCreateDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "FORMAT_NOT_SET"
  | "ALREADY_EXISTS"
  | "GROUPS_INCOMPLETE"
  | "MIN_TEAMS_REQUIRED";

export function evaluateBracketCreate(input: {
  status: LeagueStatus;
  format: LeagueFormat | null;
  hasBracket: boolean;
  groupsReady: boolean;
  qualifierCount: number;
}): BracketCreateDenial | null {
  if (input.status === "FINISHED") return "FINISHED";
  if (input.status !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (input.format === null) return "FORMAT_NOT_SET";
  if (input.hasBracket) return "ALREADY_EXISTS";
  if (isGroupedFormat(input.format) && !input.groupsReady)
    return "GROUPS_INCOMPLETE";
  if (input.qualifierCount < 2) return "MIN_TEAMS_REQUIRED";
  return null;
}

export type BracketDeleteDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "BRACKET_STARTED";

export function evaluateBracketDelete(input: {
  status: LeagueStatus;
  hasStartedBracketGames: boolean;
}): BracketDeleteDenial | null {
  if (input.status === "FINISHED") return "FINISHED";
  if (input.status !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (input.hasStartedBracketGames) return "BRACKET_STARTED";
  return null;
}

export type BracketStatusDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "BRACKET_STARTED";

export function evaluateBracketStatusChange(input: {
  leagueStatus: LeagueStatus;
  currentStatus: BracketStatus;
  targetStatus: BracketStatus;
  hasStartedBracketGames: boolean;
}): BracketStatusDenial | null {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.leagueStatus !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (
    input.currentStatus === "PUBLISHED" &&
    input.targetStatus === "DRAFT" &&
    input.hasStartedBracketGames
  ) {
    return "BRACKET_STARTED";
  }
  return null;
}

export type RoundBestOfDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "ROUND_STARTED"
  | "BEST_OF_TOO_SMALL";

export function evaluateRoundBestOfChange(input: {
  leagueStatus: LeagueStatus;
  bestOf?: number;
  hasStartedRoundGames: boolean;
  maxNonCanceledGamesInRound: number;
}): RoundBestOfDenial | null {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.leagueStatus !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (input.hasStartedRoundGames) return "ROUND_STARTED";
  if (
    input.bestOf !== undefined &&
    input.bestOf < input.maxNonCanceledGamesInRound
  ) {
    return "BEST_OF_TOO_SMALL";
  }
  return null;
}

export type SlotSwapDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "SLOT_NOT_INITIAL"
  | "SERIES_HAS_GAMES";

export function evaluateSlotSwap(input: {
  leagueStatus: LeagueStatus;
  isInitialSlot: boolean;
  hasTeam: boolean;
  seriesHasNonCanceledGames: boolean;
}): SlotSwapDenial | null {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.leagueStatus !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (!input.isInitialSlot || !input.hasTeam) return "SLOT_NOT_INITIAL";
  if (input.seriesHasNonCanceledGames) return "SERIES_HAS_GAMES";
  return null;
}

export type SeriesAddGameDenial =
  | "FINISHED"
  | "LEAGUE_NOT_ACTIVE"
  | "SERIES_NOT_READY"
  | "SERIES_DECIDED"
  | "SERIES_GAME_LIMIT_REACHED";

export function evaluateSeriesAddGame(input: {
  leagueStatus: LeagueStatus;
  teamALeagueTeamId: number | null;
  teamBLeagueTeamId: number | null;
  winnerLeagueTeamId: number | null;
  nonCanceledGamesCount: number;
  bestOf: number;
}): SeriesAddGameDenial | null {
  if (input.leagueStatus === "FINISHED") return "FINISHED";
  if (input.leagueStatus !== "ACTIVE") return "LEAGUE_NOT_ACTIVE";
  if (input.teamALeagueTeamId === null || input.teamBLeagueTeamId === null)
    return "SERIES_NOT_READY";
  if (input.winnerLeagueTeamId !== null) return "SERIES_DECIDED";
  if (input.nonCanceledGamesCount >= input.bestOf)
    return "SERIES_GAME_LIMIT_REACHED";
  return null;
}
