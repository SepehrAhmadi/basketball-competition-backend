import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { createModuleLogger } from "../../../../logger/logger.ts";

const socketLogger = createModuleLogger("socket");
import { messages } from "../../../../language/message.ts";
import { isGroupedFormat } from "../../format/lib/format.rules.ts";
import {
  loadActiveLeagueTeam,
  loadCompetitionEdition,
  unwrap,
  type CompetitionEdition,
} from "../../lib/competition.access.ts";
import { isEditionPubliclyVisible } from "../../../leagues/editions/lib/league-edition.visibility.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
import {
  lockBracket,
  lockBracketSeries,
  lockGroups,
} from "../../lib/competition.locks.ts";
import { lockLeagueTeams } from "../../../leagues/editions/lib/league-edition.locks.ts";
import {
  hasDependentSeriesGames,
  syncBracketSeriesProgression,
} from "../../brackets/lib/brackets.progression.ts";
import {
  buildResultData,
  evaluateGameActions,
  evaluatePairQuota,
  getGamesLockReason,
  notSwappedGameIds,
  type PairGame,
  type ResultDenial,
  type ResultInput,
} from "../lib/games.rules.ts";
import {
  buildGamesLock,
  buildUnfinishedGamesIssues,
} from "../lib/games.advisories.ts";
import {
  buildGamesWhere,
  countGamesByStatus,
  countResultPending,
  gameInclude,
  gamesOrderBy,
  loadDependentSeriesIds,
  loadPairGames,
  type GameRow,
  type GamesListQuery,
} from "../lib/games.queries.ts";
import { toAdminGameItem } from "../lib/games.mapper.ts";
import {
  emitGameScoresheetUpdated,
  emitLiveGameSummaryUpdated,
  hasGameLiveSubscribers,
  hasLiveGamesListSubscribers,
} from "../../../../realtime/game-live.emitter.ts";
import type { LiveScoresheetUpdateReason } from "../../../../realtime/realtime.types.ts";
import {
  loadGameEvents,
  loadGameStats,
  loadTeamEligiblePlayers,
} from "../../player-stats/lib/stats.queries.ts";
import { toPublicScoresheet } from "../../player-stats/lib/stats.mapper.ts";
import type { GameResultType } from "../../../../prisma/generated/prisma/enums.ts";
import type {
  GameStatus,
  GroupRoundType,
} from "../../../../prisma/generated/prisma/enums.ts";
import { jalaliToGregorianOrNull } from "../../../../utils/date.util.ts";
import { toEditionSummary } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import {
  assertGamesCreatable,
  loadGame,
  loadGameWriteContext,
  loadRescheduleSource,
  throwGameDenial,
} from "../lib/games.access.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

interface CreateGameInput {
  bracketSeriesId?: number | null;
  homeLeagueTeamId: number;
  awayLeagueTeamId: number;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  rescheduledFromGameId?: number | null;
}

const RESULT_DENIAL_MESSAGES: Record<ResultDenial, string> = {
  SCORE_INVALID: messages.error.game.scoreInvalid,
  TIE_NOT_ALLOWED: messages.error.game.tieNotAllowed,
  FORFEIT_TEAM_INVALID: messages.error.game.forfeitTeamInvalid,
};

async function notSwappedFor(
  leagueEdition: CompetitionEdition,
  rows: GameRow[],
): Promise<Set<number>> {
  if (leagueEdition.groupRoundType !== "DOUBLE_ROUND") return new Set();
  const groupRows = rows.filter((r) => r.group !== null);
  if (groupRows.length === 0) return new Set();
  const pairGames = await loadPairGames(leagueEdition.id, groupRows);
  return notSwappedGameIds(pairGames, leagueEdition.groupRoundType);
}

async function loadDependencyContext(
  leagueEditionId: number,
  rows: GameRow[],
): Promise<{ hasBracket: boolean; dependentSeriesIds: Set<number> }> {
  const hasGroupGame = rows.some((r) => r.group !== null);
  const seriesIds = rows
    .map((r) => r.bracketSeries?.id)
    .filter((id): id is number => id != null);

  const [bracketCount, dependentSeriesIds] = await Promise.all([
    hasGroupGame
      ? prisma.bracket.count({ where: { leagueEditionId } })
      : Promise.resolve(0),
    loadDependentSeriesIds(leagueEditionId, seriesIds),
  ]);

  return { hasBracket: bracketCount > 0, dependentSeriesIds };
}

function toItem(
  leagueEdition: CompetitionEdition,
  row: GameRow,
  notSwappedIds: ReadonlySet<number>,
  deps: { hasBracket: boolean; dependentSeriesIds: ReadonlySet<number> },
) {
  return toAdminGameItem(row, {
    leagueStatus: leagueEdition.status,
    leagueStartDate: leagueEdition.startDate,
    leagueEndDate: leagueEdition.endDate,
    notSwappedIds,
    hasBracket: deps.hasBracket,
    dependentSeriesIds: deps.dependentSeriesIds,
  });
}

async function toItemWithContext(leagueEdition: CompetitionEdition, row: GameRow) {
  const [notSwappedIds, deps] = await Promise.all([
    notSwappedFor(leagueEdition, [row]),
    loadDependencyContext(leagueEdition.id, [row]),
  ]);
  return toItem(leagueEdition, row, notSwappedIds, deps);
}

async function broadcastGameLiveChange(
  leagueEdition: CompetitionEdition,
  game: GameRow,
  reason: LiveScoresheetUpdateReason,
) {
  if (!isEditionPubliclyVisible(leagueEdition)) return;
  const hasRoom = hasGameLiveSubscribers(game.id);
  const hasList = hasLiveGamesListSubscribers();
  if (!hasRoom && !hasList) return;

  const timestamp = new Date().toISOString();
  try {
    if (hasList) {
      emitLiveGameSummaryUpdated({
        gameId: game.id,
        leagueEditionId: leagueEdition.id,
        status: game.status as GameStatus,
        currentPeriod: game.currentPeriod,
        homeScore: game.homeScore,
        awayScore: game.awayScore,
        resultType: (game.resultType as GameResultType | null) ?? null,
        timestamp,
      });
    }
    if (hasRoom) {
      const [players, stats, events] = await Promise.all([
        loadTeamEligiblePlayers([game.homeLeagueTeamId, game.awayLeagueTeamId]),
        loadGameStats(game.id),
        loadGameEvents(game.id),
      ]);
      const scoresheet = toPublicScoresheet({
        leagueEdition,
        game,
        players,
        stats,
        events,
      });
      emitGameScoresheetUpdated({
        gameId: game.id,
        leagueEditionId: leagueEdition.id,
        reason,
        scoresheet,
        latestEvent: null,
        timestamp,
      });
    }
  } catch (err) {
    socketLogger.error(
      { err, gameId: game.id, reason },
      "broadcastGameLiveChange failed",
    );
  }
}

function emptySummary() {
  return {
    byStatus: { SCHEDULED: 0, LIVE: 0, FINISHED: 0, CANCELED: 0 },
    resultPending: 0,
    unfinished: 0,
    issues: [],
  };
}

async function listGames(
  leagueEditionId: number,
  query: GamesListQuery,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const lock = buildGamesLock(
    getGamesLockReason({ status: leagueEdition.status, format: leagueEdition.format }),
  );
  const header = { edition: toEditionSummary(leagueEdition), lock };
  if (leagueEdition.format === null) {
    return {
      ...header,
      items: [],
      total: 0,
      page: query.page,
      pageSize: query.pageSize,
      summary: emptySummary(),
    };
  }
  const where = buildGamesWhere(leagueEditionId, query);
  const [rows, total, statusCounts, resultPending] = await prisma.$transaction([
    prisma.game.findMany({
      where,
      orderBy: gamesOrderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: gameInclude,
    }),
    prisma.game.count({ where }),
    countGamesByStatus(leagueEditionId),
    countResultPending(leagueEditionId),
  ]);
  const [notSwappedIds, deps] = await Promise.all([
    notSwappedFor(leagueEdition, rows),
    loadDependencyContext(leagueEditionId, rows),
  ]);
  const byStatus: Record<GameStatus, number> = {
    SCHEDULED: 0,
    LIVE: 0,
    FINISHED: 0,
    CANCELED: 0,
  };
  for (const entry of statusCounts) {
    byStatus[entry.status] = entry._count._all;
  }
  const unfinished = byStatus.SCHEDULED + byStatus.LIVE;
  return {
    ...header,
    items: rows.map((row) => toItem(leagueEdition, row, notSwappedIds, deps)),
    total,
    page: query.page,
    pageSize: query.pageSize,
    summary: {
      byStatus,
      resultPending,
      unfinished,
      issues: buildUnfinishedGamesIssues(unfinished),
    },
  };
}

async function getGame(
  leagueEditionId: number,
  gameId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const [leagueEdition, game] = await Promise.allSettled([
    loadCompetitionEdition(leagueEditionId, {
      organizerId: organizerIdFromScope(scope),
    }),
    loadGame(leagueEditionId, gameId),
  ]);
  const loadedEdition = unwrap(leagueEdition);
  return toItemWithContext(loadedEdition, unwrap(game));
}

async function createBracketGame(
  leagueEdition: CompetitionEdition,
  input: CreateGameInput,
) {
  const bracketSeriesId = input.bracketSeriesId!;
  let created: GameRow;
  try {
    created = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueTeams(
        tx,
        [input.homeLeagueTeamId, input.awayLeagueTeamId],
        leagueEdition.id,
      );
      const activeTeamCount = await tx.leagueTeam.count({
        where: {
          id: { in: [input.homeLeagueTeamId, input.awayLeagueTeamId] },
          leagueEditionId: leagueEdition.id,
          status: "ACTIVE",
        },
      });
      if (activeTeamCount !== 2)
        throw new AppError(404, messages.error.leagueTeam.notFound);

      const bracket = await tx.bracket.findUnique({
        where: { leagueEditionId: leagueEdition.id },
        select: { id: true },
      });
      if (!bracket) throw new AppError(404, messages.error.game.seriesNotFound);

      await lockBracket(tx, bracket.id, leagueEdition.id);
      await lockBracketSeries(tx, [bracketSeriesId], bracket.id);

      const series = await tx.bracketSeries.findFirst({
        where: { id: bracketSeriesId, bracketId: bracket.id },
        select: {
          id: true,
          teamALeagueTeamId: true,
          teamBLeagueTeamId: true,
          winnerLeagueTeamId: true,
          round: { select: { bestOf: true } },
        },
      });
      if (!series) throw new AppError(404, messages.error.game.seriesNotFound);

      if (series.teamALeagueTeamId === null || series.teamBLeagueTeamId === null)
        throw new AppError(409, messages.error.game.seriesNotReady);

      const matchesTeams =
        (input.homeLeagueTeamId === series.teamALeagueTeamId &&
          input.awayLeagueTeamId === series.teamBLeagueTeamId) ||
        (input.homeLeagueTeamId === series.teamBLeagueTeamId &&
          input.awayLeagueTeamId === series.teamALeagueTeamId);
      if (!matchesTeams)
        throw new AppError(400, messages.error.game.seriesTeamsMismatch);

      if (series.winnerLeagueTeamId !== null)
        throw new AppError(409, messages.error.game.seriesAlreadyDecided);

      const nonCanceledCount = await tx.game.count({
        where: {
          bracketSeriesId: series.id,
          status: { not: "CANCELED" },
        },
      });
      if (nonCanceledCount >= series.round.bestOf)
        throw new AppError(409, messages.error.game.seriesGameLimitReached);

      let gameNumberInSeries: number;
      if (input.rescheduledFromGameId != null) {
        const source = await loadRescheduleSource(
          leagueEdition.id,
          input.rescheduledFromGameId,
          input.homeLeagueTeamId,
          input.awayLeagueTeamId,
          tx,
        );
        if (source.bracketSeriesId !== series.id) {
          throw new AppError(409, messages.error.game.rescheduleSourceInvalid);
        }
        if (source.gameNumberInSeries !== null) {
          gameNumberInSeries = source.gameNumberInSeries;
        } else {
          const maxNum = await tx.game.aggregate({
            where: { bracketSeriesId: series.id },
            _max: { gameNumberInSeries: true },
          });
          gameNumberInSeries = (maxNum._max.gameNumberInSeries ?? 0) + 1;
        }
      } else {
        const maxNum = await tx.game.aggregate({
          where: { bracketSeriesId: series.id },
          _max: { gameNumberInSeries: true },
        });
        gameNumberInSeries = (maxNum._max.gameNumberInSeries ?? 0) + 1;
      }

      return tx.game.create({
        data: {
          leagueEditionId: leagueEdition.id,
          groupId: null,
          bracketSeriesId: series.id,
          gameNumberInSeries,
          homeLeagueTeamId: input.homeLeagueTeamId,
          awayLeagueTeamId: input.awayLeagueTeamId,
          scheduledDate: jalaliToGregorianOrNull(input.scheduledDate),
          scheduledTime: input.scheduledTime ?? null,
          rescheduledFromGameId: input.rescheduledFromGameId ?? null,
        },
        include: gameInclude,
      });
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002")
      throw new AppError(409, messages.error.game.alreadyRescheduled);
    throw err;
  }

  return toItem(leagueEdition, created, new Set(), {
    hasBracket: false,
    dependentSeriesIds: new Set(),
  });
}

async function createGroupGame(
  leagueEdition: CompetitionEdition,
  input: CreateGameInput,
) {
  if (!isGroupedFormat(leagueEdition.format))
    throw new AppError(409, messages.error.game.formatNotGrouped);

  const initialBracketCount = await prisma.bracket.count({
    where: { leagueEditionId: leagueEdition.id },
  });
  if (initialBracketCount > 0)
    throw new AppError(409, messages.error.game.bracketExists);

  let result: { created: GameRow; existingPair: PairGame[] };
  try {
    result = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueTeams(
        tx,
        [input.homeLeagueTeamId, input.awayLeagueTeamId],
        leagueEdition.id,
      );
      const activeTeamCount = await tx.leagueTeam.count({
        where: {
          id: { in: [input.homeLeagueTeamId, input.awayLeagueTeamId] },
          leagueEditionId: leagueEdition.id,
          status: "ACTIVE",
        },
      });
      if (activeTeamCount !== 2)
        throw new AppError(404, messages.error.leagueTeam.notFound);

      const loadMemberships = () =>
        tx.groupTeam.findMany({
          where: {
            leagueTeamId: {
              in: [input.homeLeagueTeamId, input.awayLeagueTeamId],
            },
            group: { leagueEditionId: leagueEdition.id },
          },
          select: { groupId: true, leagueTeamId: true },
        });
      const memberships = await loadMemberships();
      const homeMembership = memberships.find(
        (m) => m.leagueTeamId === input.homeLeagueTeamId,
      );
      const awayMembership = memberships.find(
        (m) => m.leagueTeamId === input.awayLeagueTeamId,
      );
      if (!homeMembership || !awayMembership)
        throw new AppError(400, messages.error.game.teamNotGrouped);
      if (homeMembership.groupId !== awayMembership.groupId)
        throw new AppError(400, messages.error.game.teamsNotInSameGroup);

      const groupId = homeMembership.groupId;
      await lockGroups(tx, [groupId], leagueEdition.id);

      const bracketCount = await tx.bracket.count({
        where: { leagueEditionId: leagueEdition.id },
      });
      if (bracketCount > 0)
        throw new AppError(409, messages.error.game.bracketExists);

      // Re-read: a team may have moved while waiting for the lock.
      const locked = await loadMemberships();
      if (
        locked.length !== 2 ||
        locked.some((m) => m.groupId !== groupId)
      )
        throw new AppError(409, messages.error.group.teamAssignConflict);

      const existingPair = await loadPairGames(
        leagueEdition.id,
        [
          {
            homeLeagueTeamId: input.homeLeagueTeamId,
            awayLeagueTeamId: input.awayLeagueTeamId,
          },
        ],
        tx,
      );
      const quota = evaluatePairQuota(
        existingPair.length,
        (leagueEdition.groupRoundType ?? "ONE_ROUND") as GroupRoundType,
      );
      if (!quota.allowed)
        throw new AppError(409, messages.error.game.pairLimitReached);

      if (input.rescheduledFromGameId != null) {
        const source = await loadRescheduleSource(
          leagueEdition.id,
          input.rescheduledFromGameId,
          input.homeLeagueTeamId,
          input.awayLeagueTeamId,
          tx,
        );
        if (source.groupId !== groupId) {
          throw new AppError(409, messages.error.game.rescheduleSourceInvalid);
        }
      }
      const created = await tx.game.create({
        data: {
          leagueEditionId: leagueEdition.id,
          groupId,
          bracketSeriesId: null,
          gameNumberInSeries: null,
          homeLeagueTeamId: input.homeLeagueTeamId,
          awayLeagueTeamId: input.awayLeagueTeamId,
          scheduledDate: jalaliToGregorianOrNull(input.scheduledDate),
          scheduledTime: input.scheduledTime ?? null,
          rescheduledFromGameId: input.rescheduledFromGameId ?? null,
        },
        include: gameInclude,
      });
      return { created, existingPair };
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002")
      throw new AppError(409, messages.error.game.alreadyRescheduled);

    throw err;
  }
  const notSwappedIds = notSwappedGameIds(
    [...result.existingPair, result.created],
    leagueEdition.groupRoundType,
  );
  return toItem(leagueEdition, result.created, notSwappedIds, {
    hasBracket: false,
    dependentSeriesIds: new Set(),
  });
}

async function createGame(
  leagueEditionId: number,
  input: CreateGameInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  assertGamesCreatable(leagueEdition);

  const [home, away] = await Promise.allSettled([
    loadActiveLeagueTeam(leagueEditionId, input.homeLeagueTeamId),
    loadActiveLeagueTeam(leagueEditionId, input.awayLeagueTeamId),
  ]);
  unwrap(home);
  unwrap(away);

  if (input.homeLeagueTeamId === input.awayLeagueTeamId)
    throw new AppError(400, messages.error.game.sameTeam);

  if (input.bracketSeriesId != null) {
    return createBracketGame(leagueEdition, input);
  }
  return createGroupGame(leagueEdition, input);
}

async function updateSchedule(
  leagueEditionId: number,
  gameId: number,
  input: { scheduledDate?: string | null; scheduledTime?: string | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, game } = await loadGameWriteContext(
    leagueEditionId,
    gameId,
    { organizerId: organizerIdFromScope(scope) },
  );
  const deps = await loadDependencyContext(leagueEditionId, [game]);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
    bracketExists: game.group !== null && deps.hasBracket,
    dependentStarted:
      game.bracketSeries !== null &&
      deps.dependentSeriesIds.has(game.bracketSeries.id),
  });
  throwGameDenial("schedule", actions.schedule);
  const data: { scheduledDate?: Date | null; scheduledTime?: string | null } =
    {};
  if (input.scheduledDate !== undefined)
    data.scheduledDate = jalaliToGregorianOrNull(input.scheduledDate);
  if (input.scheduledTime !== undefined)
    data.scheduledTime = input.scheduledTime;
  const updated = await prisma.game.update({
    where: { id: gameId },
    data,
    include: gameInclude,
  });
  return toItemWithContext(leagueEdition, updated);
}

async function updateStatus(
  leagueEditionId: number,
  gameId: number,
  input: { status: "LIVE" | "CANCELED"; cancelReason?: string | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, game } = await loadGameWriteContext(
    leagueEditionId,
    gameId,
    { organizerId: organizerIdFromScope(scope) },
  );
  const deps = await loadDependencyContext(leagueEditionId, [game]);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
    bracketExists: game.group !== null && deps.hasBracket,
    dependentStarted:
      game.bracketSeries !== null &&
      deps.dependentSeriesIds.has(game.bracketSeries.id),
  });
  if (input.status === "LIVE") throwGameDenial("start", actions.start);
  else throwGameDenial("cancel", actions.cancel);
  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: input.status,
      ...(input.status === "LIVE"
        ? { currentPeriod: game.currentPeriod ?? 1 }
        : {}),
      ...(input.status === "CANCELED"
        ? { cancelReason: input.cancelReason ?? null }
        : {}),
    },
    include: gameInclude,
  });
  const item = await toItemWithContext(leagueEdition, updated);
  await broadcastGameLiveChange(leagueEdition, updated, "STATUS_CHANGED");
  return item;
}

async function enterResult(
  leagueEditionId: number,
  gameId: number,
  input: ResultInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, game } = await loadGameWriteContext(
    leagueEditionId,
    gameId,
    { organizerId: organizerIdFromScope(scope) },
  );

  const updated = await runReadCommittedTransaction(async (tx) => {
    if (game.bracketSeriesId !== null) {
      const ref = await tx.bracketSeries.findUnique({
        where: { id: game.bracketSeriesId },
        select: { id: true, bracketId: true, nextSeriesId: true },
      });
      if (ref) {
        await lockBracketSeries(
          tx,
          ref.nextSeriesId ? [ref.id, ref.nextSeriesId] : [ref.id],
          ref.bracketId,
        );
      }
    }

    const freshGame = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!freshGame) throw new AppError(404, messages.error.game.notFound);

    const [bracketCount, dependentStarted] = await Promise.all([
      freshGame.groupId !== null
        ? tx.bracket.count({ where: { leagueEditionId } })
        : Promise.resolve(0),
      freshGame.bracketSeriesId !== null
        ? hasDependentSeriesGames(tx, freshGame.bracketSeriesId)
        : Promise.resolve(false),
    ]);

    const actions = evaluateGameActions({
      status: freshGame.status,
      leagueStatus: leagueEdition.status,
      hasReplacement: freshGame.rescheduledTo !== null,
      bracketExists: freshGame.groupId !== null && bracketCount > 0,
      dependentStarted,
    });
    throwGameDenial("result", actions.result);

    if (freshGame.bracketSeriesId !== null && freshGame.status !== "FINISHED") {
      const series = await tx.bracketSeries.findUnique({
        where: { id: freshGame.bracketSeriesId },
        select: { winnerLeagueTeamId: true },
      });
      if (series?.winnerLeagueTeamId !== null) {
        throw new AppError(409, messages.error.game.seriesAlreadyDecided);
      }
    }

    const built = buildResultData(input, {
      homeLeagueTeamId: freshGame.homeLeagueTeamId,
      awayLeagueTeamId: freshGame.awayLeagueTeamId,
    });
    if (!built.ok)
      throw new AppError(400, RESULT_DENIAL_MESSAGES[built.reason]);

    if (built.data.resultType === "FORFEIT") {
      await tx.gameEvent.deleteMany({ where: { gameId } });
      await tx.playerGameStat.deleteMany({ where: { gameId } });
    } else {
      await tx.playerGameStat.updateMany({
        where: { gameId, isOnCourt: true },
        data: { isOnCourt: false },
      });
    }

    const saved = await tx.game.update({
      where: { id: gameId },
      data: {
        ...built.data,
        status: "FINISHED",
        cancelReason: null,
        resultNote: input.resultNote ?? null,
        ...(built.data.resultType === "FORFEIT" ? { currentPeriod: null } : {}),
      },
      include: gameInclude,
    });

    if (freshGame.bracketSeriesId !== null) {
      await syncBracketSeriesProgression(tx, freshGame.bracketSeriesId);
    }

    return saved;
  });

  const item = await toItemWithContext(leagueEdition, updated);
  await broadcastGameLiveChange(leagueEdition, updated, "RESULT_ENTERED");
  return item;
}

async function clearResult(
  leagueEditionId: number,
  gameId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, game } = await loadGameWriteContext(
    leagueEditionId,
    gameId,
    { organizerId: organizerIdFromScope(scope) },
  );

  const updated = await runReadCommittedTransaction(async (tx) => {
    if (game.bracketSeriesId !== null) {
      const ref = await tx.bracketSeries.findUnique({
        where: { id: game.bracketSeriesId },
        select: { id: true, bracketId: true, nextSeriesId: true },
      });
      if (ref) {
        await lockBracketSeries(
          tx,
          ref.nextSeriesId ? [ref.id, ref.nextSeriesId] : [ref.id],
          ref.bracketId,
        );
      }
    }

    const freshGame = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!freshGame) throw new AppError(404, messages.error.game.notFound);

    const [bracketCount, dependentStarted] = await Promise.all([
      freshGame.groupId !== null
        ? tx.bracket.count({ where: { leagueEditionId } })
        : Promise.resolve(0),
      freshGame.bracketSeriesId !== null
        ? hasDependentSeriesGames(tx, freshGame.bracketSeriesId)
        : Promise.resolve(false),
    ]);

    const actions = evaluateGameActions({
      status: freshGame.status,
      leagueStatus: leagueEdition.status,
      hasReplacement: freshGame.rescheduledTo !== null,
      bracketExists: freshGame.groupId !== null && bracketCount > 0,
      dependentStarted,
    });
    throwGameDenial("result", actions.result);

    if (freshGame.status !== "FINISHED")
      throw new AppError(409, messages.error.game.noResultToClear);

    await tx.gameEvent.deleteMany({ where: { gameId } });
    await tx.playerGameStat.deleteMany({ where: { gameId } });

    const saved = await tx.game.update({
      where: { id: gameId },
      data: {
        status: "SCHEDULED",
        currentPeriod: null,
        homeScore: null,
        awayScore: null,
        resultType: null,
        forfeitLeagueTeamId: null,
        resultNote: null,
      },
      include: gameInclude,
    });

    if (freshGame.bracketSeriesId !== null) {
      await syncBracketSeriesProgression(tx, freshGame.bracketSeriesId);
    }

    return saved;
  });

  const item = await toItemWithContext(leagueEdition, updated);
  await broadcastGameLiveChange(leagueEdition, updated, "RESULT_CLEARED");
  return item;
}

async function deleteGame(
  leagueEditionId: number,
  gameId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, game } = await loadGameWriteContext(
    leagueEditionId,
    gameId,
    { organizerId: organizerIdFromScope(scope) },
  );
  const deps = await loadDependencyContext(leagueEditionId, [game]);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
    bracketExists: game.group !== null && deps.hasBracket,
    dependentStarted:
      game.bracketSeries !== null &&
      deps.dependentSeriesIds.has(game.bracketSeries.id),
  });
  throwGameDenial("delete", actions.delete);
  await prisma.game.delete({ where: { id: gameId } });
  return { id: gameId };
}

export default {
  listGames,
  getGame,
  createGame,
  updateSchedule,
  updateStatus,
  enterResult,
  clearResult,
  deleteGame,
};
