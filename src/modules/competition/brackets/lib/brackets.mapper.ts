import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type {
  BracketSlot,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { BracketRow, BracketSeriesRow, BracketTeamRow } from "./brackets.queries.ts";
import {
  deriveSeriesStatus,
  evaluateBracketDelete,
  evaluateBracketStatusChange,
  evaluateRoundBestOfChange,
  evaluateSeriesAddGame,
  evaluateSeriesOutcome,
  evaluateSlotSwap,
} from "./brackets.rules.ts";
import {
  buildBracketDeleteLock,
  buildBracketIssues,
  buildBracketStatusLock,
  buildRoundBestOfLock,
  buildSeriesAddGameLock,
  buildSlotSwapLock,
} from "./brackets.advisories.ts";

export interface BracketTeamItem {
  leagueTeamId: number;
  team: { id: number; name: string; logoUrl: string | null };
  organization: { id: number; name: string } | null;
  teamStatus?: string;
}

export function toBracketTeamItem(
  row: BracketTeamRow,
  options?: { includeTeamStatus?: boolean },
): BracketTeamItem {
  return {
    leagueTeamId: row.id,
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, process.env.BASE_URL),
    },
    organization: row.team.organization,
    ...(options?.includeTeamStatus ? { teamStatus: row.team.status } : {}),
  };
}

export function buildFeederMap(
  series: Pick<BracketSeriesRow, "id" | "nextSeriesId" | "feedsIntoSlot">[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of series) {
    if (item.nextSeriesId !== null && item.feedsIntoSlot !== null) {
      map.set(`${item.nextSeriesId}:${item.feedsIntoSlot}`, item.id);
    }
  }
  return map;
}

function mapSeriesSlotBase(
  item: BracketSeriesRow,
  slot: BracketSlot,
  feederMap: Map<string, number>,
  includeTeamStatus: boolean,
) {
  const row = slot === "A" ? item.teamA : item.teamB;
  const seed = slot === "A" ? item.teamASeed : item.teamBSeed;
  const fromSeriesId = feederMap.get(`${item.id}:${slot}`) ?? null;
  const isInitialSlot = fromSeriesId === null;
  const isBye = isInitialSlot && item.roundNumber > 1 && row !== null;
  const mapped = row ? toBracketTeamItem(row, { includeTeamStatus }) : null;

  return {
    base: {
      leagueTeamId: mapped ? mapped.leagueTeamId : null,
      seed,
      team: mapped ? mapped.team : null,
      organization: mapped ? mapped.organization : null,
      ...(mapped?.teamStatus !== undefined ? { teamStatus: mapped.teamStatus } : {}),
      isBye,
      fromSeriesId,
    },
    isInitialSlot,
    hasTeam: row !== null,
    row,
  };
}

function computeSeriesMetrics(item: BracketSeriesRow) {
  const finishedGames = item.games.filter(
    (g): g is typeof g & { homeScore: number; awayScore: number } =>
      g.status === "FINISHED" && g.homeScore !== null && g.awayScore !== null,
  );
  const nonCanceledGamesCount = item.games.filter(
    (g) => g.status !== "CANCELED",
  ).length;
  const hasLiveOrFinishedGame = item.games.some(
    (g) => g.status === "LIVE" || g.status === "FINISHED",
  );
  const outcome = evaluateSeriesOutcome({
    bestOf: item.round.bestOf,
    teamALeagueTeamId: item.teamALeagueTeamId,
    teamBLeagueTeamId: item.teamBLeagueTeamId,
    finishedGames,
  });
  const status = deriveSeriesStatus({
    teamALeagueTeamId: item.teamALeagueTeamId,
    teamBLeagueTeamId: item.teamBLeagueTeamId,
    winnerLeagueTeamId: item.winnerLeagueTeamId,
    nonCanceledGamesCount,
    hasLiveOrFinishedGame,
  });

  return {
    winsA: outcome.winsA,
    winsB: outcome.winsB,
    nonCanceledGamesCount,
    hasLiveOrFinishedGame,
    status,
  };
}

function extractSeeds(
  series: BracketSeriesRow[],
  feederMap: Map<string, number>,
  includeTeamStatus: boolean,
) {
  const seeds: Array<{
    seed: number;
    leagueTeamId: number;
    team: { id: number; name: string; logoUrl: string | null };
    organization: { id: number; name: string } | null;
    teamStatus?: string;
    isBye: boolean;
    entrySeriesId: number;
    entrySlot: BracketSlot;
  }> = [];

  for (const item of series) {
    for (const slotName of ["A", "B"] as const) {
      const fromSeriesId = feederMap.get(`${item.id}:${slotName}`) ?? null;
      const teamRow = slotName === "A" ? item.teamA : item.teamB;
      const seed = slotName === "A" ? item.teamASeed : item.teamBSeed;
      if (fromSeriesId !== null || teamRow === null || seed === null) continue;
      const mapped = toBracketTeamItem(teamRow, { includeTeamStatus });
      seeds.push({
        seed,
        leagueTeamId: mapped.leagueTeamId,
        team: mapped.team,
        organization: mapped.organization,
        ...(mapped.teamStatus !== undefined ? { teamStatus: mapped.teamStatus } : {}),
        isBye: item.roundNumber > 1,
        entrySeriesId: item.id,
        entrySlot: slotName,
      });
    }
  }

  seeds.sort((a, b) => a.seed - b.seed || a.leagueTeamId - b.leagueTeamId);
  return seeds;
}

export function toAdminBracket(bracket: BracketRow, leagueStatus: LeagueStatus) {
  const includeTeamStatus = leagueStatus === "FINISHED";
  const feederMap = buildFeederMap(bracket.series);
  const seeds = extractSeeds(bracket.series, feederMap, includeTeamStatus);

  const hasStartedBracketGames = bracket.series.some((s) =>
    s.games.some((g) => g.status === "LIVE" || g.status === "FINISHED"),
  );

  const sameGroupMatchups: { roundNumber: number; slot: number }[] = [];
  for (const s of bracket.series) {
    if (s.roundNumber !== 1) continue;
    const groupA = s.teamA?.groupTeam?.groupId ?? null;
    const groupB = s.teamB?.groupTeam?.groupId ?? null;
    if (groupA !== null && groupB !== null && groupA === groupB) {
      sameGroupMatchups.push({ roundNumber: 1, slot: s.slot });
    }
  }

  const byeCount = seeds.filter((s) => s.isBye).length;
  const firstRoundSeriesCount = bracket.series.filter(
    (s) => s.roundNumber === 1,
  ).length;

  const seriesByRound = new Map<number, BracketSeriesRow[]>();
  for (const s of bracket.series) {
    const list = seriesByRound.get(s.roundNumber) ?? [];
    list.push(s);
    seriesByRound.set(s.roundNumber, list);
  }

  const rounds = bracket.rounds.map((round) => {
    const roundSeries = seriesByRound.get(round.roundNumber) ?? [];
    const hasStartedRoundGames = roundSeries.some((s) =>
      s.games.some((g) => g.status === "LIVE" || g.status === "FINISHED"),
    );
    const maxNonCanceledGamesInRound = roundSeries.reduce(
      (max, s) =>
        Math.max(max, s.games.filter((g) => g.status !== "CANCELED").length),
      0,
    );

    const bestOfLock = buildRoundBestOfLock(
      evaluateRoundBestOfChange({
        leagueStatus,
        hasStartedRoundGames,
        maxNonCanceledGamesInRound,
      }),
    );

    const series = roundSeries.map((item) => {
      const metrics = computeSeriesMetrics(item);
      const slotA = mapSeriesSlotBase(item, "A", feederMap, includeTeamStatus);
      const slotB = mapSeriesSlotBase(item, "B", feederMap, includeTeamStatus);
      const seriesHasNonCanceledGames = metrics.nonCanceledGamesCount > 0;

      const swapLockA = buildSlotSwapLock(
        evaluateSlotSwap({
          leagueStatus,
          isInitialSlot: slotA.isInitialSlot,
          hasTeam: slotA.hasTeam,
          seriesHasNonCanceledGames,
        }),
      );
      const swapLockB = buildSlotSwapLock(
        evaluateSlotSwap({
          leagueStatus,
          isInitialSlot: slotB.isInitialSlot,
          hasTeam: slotB.hasTeam,
          seriesHasNonCanceledGames,
        }),
      );
      const addGameLock = buildSeriesAddGameLock(
        evaluateSeriesAddGame({
          leagueStatus,
          teamALeagueTeamId: item.teamALeagueTeamId,
          teamBLeagueTeamId: item.teamBLeagueTeamId,
          winnerLeagueTeamId: item.winnerLeagueTeamId,
          nonCanceledGamesCount: metrics.nonCanceledGamesCount,
          bestOf: item.round.bestOf,
        }),
      );

      return {
        id: item.id,
        roundNumber: item.roundNumber,
        slot: item.slot,
        status: metrics.status,
        bestOf: item.round.bestOf,
        winsA: metrics.winsA,
        winsB: metrics.winsB,
        winnerLeagueTeamId: item.winnerLeagueTeamId,
        nextSeriesId: item.nextSeriesId,
        feedsIntoSlot: item.feedsIntoSlot,
        gamesCount: metrics.nonCanceledGamesCount,
        teamA: { ...slotA.base, swapLock: swapLockA },
        teamB: { ...slotB.base, swapLock: swapLockB },
        addGameLock,
      };
    });

    return {
      roundNumber: round.roundNumber,
      bestOf: round.bestOf,
      bestOfLock,
      series,
    };
  });

  return {
    id: bracket.id,
    status: bracket.status,
    size: bracket.size,
    totalRounds: bracket.totalRounds,
    seeds,
    rounds,
    issues: buildBracketIssues({
      byeCount,
      firstRoundSeriesCount,
      sameGroupMatchups,
    }),
    publishLock: buildBracketStatusLock(
      evaluateBracketStatusChange({
        leagueStatus,
        currentStatus: bracket.status,
        targetStatus: "PUBLISHED",
        hasStartedBracketGames,
      }),
    ),
    unpublishLock: buildBracketStatusLock(
      evaluateBracketStatusChange({
        leagueStatus,
        currentStatus: bracket.status,
        targetStatus: "DRAFT",
        hasStartedBracketGames,
      }),
    ),
    deleteLock: buildBracketDeleteLock(
      evaluateBracketDelete({
        status: leagueStatus,
        hasStartedBracketGames,
      }),
    ),
  };
}

export function toPublicBracket(bracket: BracketRow, leagueStatus: LeagueStatus) {
  const includeTeamStatus = leagueStatus === "FINISHED";
  const feederMap = buildFeederMap(bracket.series);
  const seeds = extractSeeds(bracket.series, feederMap, includeTeamStatus);

  const seriesByRound = new Map<number, BracketSeriesRow[]>();
  for (const s of bracket.series) {
    const list = seriesByRound.get(s.roundNumber) ?? [];
    list.push(s);
    seriesByRound.set(s.roundNumber, list);
  }

  const rounds = bracket.rounds.map((round) => {
    const roundSeries = seriesByRound.get(round.roundNumber) ?? [];
    return {
      roundNumber: round.roundNumber,
      bestOf: round.bestOf,
      series: roundSeries.map((item) => {
        const metrics = computeSeriesMetrics(item);
        const slotA = mapSeriesSlotBase(item, "A", feederMap, includeTeamStatus);
        const slotB = mapSeriesSlotBase(item, "B", feederMap, includeTeamStatus);
        return {
          id: item.id,
          roundNumber: item.roundNumber,
          slot: item.slot,
          status: metrics.status,
          bestOf: item.round.bestOf,
          winsA: metrics.winsA,
          winsB: metrics.winsB,
          winnerLeagueTeamId: item.winnerLeagueTeamId,
          nextSeriesId: item.nextSeriesId,
          feedsIntoSlot: item.feedsIntoSlot,
          gamesCount: metrics.nonCanceledGamesCount,
          teamA: slotA.base,
          teamB: slotB.base,
        };
      }),
    };
  });

  return {
    id: bracket.id,
    status: bracket.status,
    size: bracket.size,
    totalRounds: bracket.totalRounds,
    seeds,
    rounds,
  };
}
