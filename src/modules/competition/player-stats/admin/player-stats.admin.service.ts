import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
import {
  loadCompetitionEdition,
  unwrap,
  type CompetitionEdition,
} from "../../lib/competition.access.ts";
import { isEditionPubliclyVisible } from "../../../leagues/editions/lib/league-edition.visibility.ts";
import { lockBracketSeries, lockGame } from "../../lib/competition.locks.ts";
import { loadGame } from "../../games/lib/games.access.ts";
import {
  gameInclude,
  loadDependentSeriesIds,
  loadPairGames,
  type GameRow,
} from "../../games/lib/games.queries.ts";
import { evaluateNormalResult, notSwappedGameIds } from "../../games/lib/games.rules.ts";
import { syncBracketSeriesProgression } from "../../brackets/lib/brackets.progression.ts";
import type {
  GameResultType,
  GameStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import {
  loadScoresheetDependencies,
  throwLiveLock,
  throwStatsLock,
} from "../lib/stats.access.ts";
import {
  loadGameEvents,
  loadGameStats,
  loadTeamEligiblePlayers,
  recomputeGameScoresFromEvents,
} from "../lib/stats.queries.ts";
import { toAdminScoresheet, toPublicScoresheet } from "../lib/stats.mapper.ts";
import {
  emitGameScoresheetUpdated,
  emitLiveGameSummaryUpdated,
  hasGameLiveSubscribers,
  hasLiveGamesListSubscribers,
} from "../../../../realtime/game-live.emitter.ts";
import type { LiveScoresheetUpdateReason } from "../../../../realtime/realtime.types.ts";
import {
  computePoints,
  evaluateLiveLock,
  evaluateStatsLock,
  getEventDelta,
  MAX_ON_COURT_PLAYERS,
  type StatCounters,
  type StatEventType,
} from "../lib/stats.rules.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

type UpdateLineupInput =
  | { mode: "SET_STARTERS"; leagueTeamId: number; memberIds: number[] }
  | {
      mode: "SUBSTITUTE";
      leagueTeamId: number;
      outMemberId?: number | null;
      inMemberId: number;
    };

type ManualStatRowInput = StatCounters & {
  leagueTeamMemberId: number;
  isStarter?: boolean;
};

async function buildAdminPayload(
  leagueEdition: CompetitionEdition,
  game: GameRow,
  broadcastReason?: LiveScoresheetUpdateReason,
) {
  const seriesIds = game.bracketSeries ? [game.bracketSeries.id] : [];
  const [players, stats, events, deps, pairGames, dependentSeriesIds] =
    await Promise.all([
      loadTeamEligiblePlayers([game.homeLeagueTeamId, game.awayLeagueTeamId]),
      loadGameStats(game.id),
      loadGameEvents(game.id),
      loadScoresheetDependencies(leagueEdition.id, game),
      leagueEdition.groupRoundType === "DOUBLE_ROUND" && game.group !== null
        ? loadPairGames(leagueEdition.id, [game])
        : Promise.resolve([]),
      loadDependentSeriesIds(leagueEdition.id, seriesIds),
    ]);

  const notSwappedIds =
    leagueEdition.groupRoundType === "DOUBLE_ROUND" && pairGames.length > 0
      ? notSwappedGameIds(pairGames, leagueEdition.groupRoundType)
      : new Set<number>();

  const adminPayload = toAdminScoresheet({
    leagueEdition,
    game,
    players,
    stats,
    events,
    notSwappedIds,
    bracketExists: deps.bracketExists,
    dependentSeriesIds,
  });

  if (broadcastReason && isEditionPubliclyVisible(leagueEdition)) {
    const timestamp = new Date().toISOString();
    if (hasGameLiveSubscribers(game.id)) {
      const publicScoresheet = toPublicScoresheet({
        leagueEdition,
        game,
        players,
        stats,
        events,
      });
      emitGameScoresheetUpdated({
        gameId: game.id,
        leagueEditionId: leagueEdition.id,
        reason: broadcastReason,
        scoresheet: publicScoresheet,
        latestEvent:
          broadcastReason === "EVENT_RECORDED" ||
          broadcastReason === "LINEUP_UPDATED"
            ? (adminPayload.recentEvents[0] ?? null)
            : null,
        timestamp,
      });
    }
    if (hasLiveGamesListSubscribers()) {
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
  }

  return adminPayload;
}

async function getAdminScoresheet(
  leagueEditionId: number,
  gameId: number,
  broadcastReason?: LiveScoresheetUpdateReason,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const [editionRes, gameRes] = await Promise.allSettled([
    loadCompetitionEdition(leagueEditionId, {
      organizerId: organizerIdFromScope(scope),
    }),
    loadGame(leagueEditionId, gameId),
  ]);
  return buildAdminPayload(unwrap(editionRes), unwrap(gameRes), broadcastReason);
}

function assertTeamInGame(
  leagueTeamId: number,
  game: { homeLeagueTeamId: number; awayLeagueTeamId: number },
) {
  if (
    leagueTeamId !== game.homeLeagueTeamId &&
    leagueTeamId !== game.awayLeagueTeamId
  ) {
    throw new AppError(409, messages.error.scoresheet.teamNotInGame);
  }
}

async function updateLineup(
  leagueEditionId: number,
  gameId: number,
  input: UpdateLineupInput,
  actorUserId?: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  await runReadCommittedTransaction(async (tx) => {
    await lockGame(tx, gameId, leagueEditionId);
    const game = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!game) throw new AppError(404, messages.error.game.notFound);

    const deps = await loadScoresheetDependencies(leagueEditionId, game, tx);
    throwLiveLock(
      evaluateLiveLock({
        status: game.status as GameStatus,
        leagueStatus: leagueEdition.status,
        bracketExists: game.groupId !== null && deps.bracketExists,
        dependentStarted: deps.dependentStarted,
      }),
    );

    assertTeamInGame(input.leagueTeamId, game);

    const eligiblePlayers = await loadTeamEligiblePlayers(
      [input.leagueTeamId],
      tx,
    );
    const activeById = new Map(
      eligiblePlayers
        .filter((p) => p.status === "ACTIVE")
        .map((p) => [p.id, p]),
    );

    const period = game.currentPeriod ?? 1;

    if (input.mode === "SET_STARTERS") {
      for (const id of input.memberIds) {
        if (!activeById.has(id)) {
          throw new AppError(409, messages.error.scoresheet.playerNotInGame);
        }
      }
      await tx.playerGameStat.updateMany({
        where: {
          gameId,
          leagueTeamId: input.leagueTeamId,
          leagueTeamMemberId: { notIn: input.memberIds },
        },
        data: { isOnCourt: false, isStarter: false },
      });
      for (const memberId of input.memberIds) {
        await tx.playerGameStat.upsert({
          where: {
            gameId_leagueTeamMemberId: { gameId, leagueTeamMemberId: memberId },
          },
          create: {
            gameId,
            leagueTeamId: input.leagueTeamId,
            leagueTeamMemberId: memberId,
            isStarter: true,
            isOnCourt: true,
          },
          update: {
            isStarter: true,
            isOnCourt: true,
          },
        });
      }
    } else {
      if (!activeById.has(input.inMemberId)) {
        throw new AppError(409, messages.error.scoresheet.playerNotInGame);
      }

      const existingStats = await tx.playerGameStat.findMany({
        where: { gameId, leagueTeamId: input.leagueTeamId },
      });
      const statByMember = new Map(
        existingStats.map((s) => [s.leagueTeamMemberId, s]),
      );
      const inStat = statByMember.get(input.inMemberId);
      if (inStat?.isOnCourt) {
        throw new AppError(409, messages.error.scoresheet.playerAlreadyOnCourt);
      }

      const onCourtCount = existingStats.filter((s) => s.isOnCourt).length;

      if (input.outMemberId !== undefined && input.outMemberId !== null) {
        if (input.outMemberId === input.inMemberId) {
          throw new AppError(409, messages.error.scoresheet.playerAlreadyOnCourt);
        }
        const outStat = statByMember.get(input.outMemberId);
        if (!outStat?.isOnCourt) {
          throw new AppError(409, messages.error.scoresheet.playerNotOnCourt);
        }
        await tx.playerGameStat.update({
          where: { id: outStat.id },
          data: { isOnCourt: false },
        });
        await tx.gameEvent.create({
          data: {
            gameId,
            leagueTeamId: input.leagueTeamId,
            leagueTeamMemberId: input.outMemberId,
            period,
            eventType: "SUB_OUT",
            pointsDelta: 0,
            createdByUserId: actorUserId ?? null,
          },
        });
      } else if (onCourtCount >= MAX_ON_COURT_PLAYERS) {
        throw new AppError(409, messages.error.scoresheet.maxOnCourt);
      }

      await tx.playerGameStat.upsert({
        where: {
          gameId_leagueTeamMemberId: {
            gameId,
            leagueTeamMemberId: input.inMemberId,
          },
        },
        create: {
          gameId,
          leagueTeamId: input.leagueTeamId,
          leagueTeamMemberId: input.inMemberId,
          isStarter: false,
          isOnCourt: true,
        },
        update: {
          isOnCourt: true,
        },
      });
      await tx.gameEvent.create({
        data: {
          gameId,
          leagueTeamId: input.leagueTeamId,
          leagueTeamMemberId: input.inMemberId,
          period,
          eventType: "SUB_IN",
          pointsDelta: 0,
          createdByUserId: actorUserId ?? null,
        },
      });
    }

    if (
      game.currentPeriod === null ||
      game.homeScore === null ||
      game.awayScore === null
    ) {
      await tx.game.update({
        where: { id: gameId },
        data: {
          currentPeriod: period,
          homeScore: game.homeScore ?? 0,
          awayScore: game.awayScore ?? 0,
        },
      });
    }
  });

  return getAdminScoresheet(leagueEditionId, gameId, "LINEUP_UPDATED", scope);
}

async function updatePeriod(
  leagueEditionId: number,
  gameId: number,
  period: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  await runReadCommittedTransaction(async (tx) => {
    await lockGame(tx, gameId, leagueEditionId);
    const game = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!game) throw new AppError(404, messages.error.game.notFound);

    const deps = await loadScoresheetDependencies(leagueEditionId, game, tx);
    throwLiveLock(
      evaluateLiveLock({
        status: game.status as GameStatus,
        leagueStatus: leagueEdition.status,
        bracketExists: game.groupId !== null && deps.bracketExists,
        dependentStarted: deps.dependentStarted,
      }),
    );

    await tx.game.update({
      where: { id: gameId },
      data: {
        currentPeriod: period,
        homeScore: game.homeScore ?? 0,
        awayScore: game.awayScore ?? 0,
      },
    });
  });

  return getAdminScoresheet(leagueEditionId, gameId, "PERIOD_CHANGED", scope);
}

async function recordEvent(
  leagueEditionId: number,
  gameId: number,
  input: { leagueTeamMemberId: number; eventType: StatEventType },
  actorUserId?: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  await runReadCommittedTransaction(async (tx) => {
    await lockGame(tx, gameId, leagueEditionId);
    const game = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!game) throw new AppError(404, messages.error.game.notFound);

    const deps = await loadScoresheetDependencies(leagueEditionId, game, tx);
    throwLiveLock(
      evaluateLiveLock({
        status: game.status as GameStatus,
        leagueStatus: leagueEdition.status,
        bracketExists: game.groupId !== null && deps.bracketExists,
        dependentStarted: deps.dependentStarted,
      }),
    );

    const players = await loadTeamEligiblePlayers(
      [game.homeLeagueTeamId, game.awayLeagueTeamId],
      tx,
    );
    const target = players.find(
      (p) => p.id === input.leagueTeamMemberId && p.status === "ACTIVE",
    );
    if (!target) {
      throw new AppError(409, messages.error.scoresheet.playerNotInGame);
    }

    const period = game.currentPeriod ?? 1;
    const delta = getEventDelta(input.eventType);

    await tx.gameEvent.create({
      data: {
        gameId,
        leagueTeamId: target.leagueTeamId,
        leagueTeamMemberId: target.id,
        period,
        eventType: input.eventType,
        pointsDelta: delta.pointsDelta,
        createdByUserId: actorUserId ?? null,
      },
    });

    await tx.playerGameStat.upsert({
      where: {
        gameId_leagueTeamMemberId: { gameId, leagueTeamMemberId: target.id },
      },
      create: {
        gameId,
        leagueTeamId: target.leagueTeamId,
        leagueTeamMemberId: target.id,
        fg2m: delta.fg2m,
        fg2a: delta.fg2a,
        fg3m: delta.fg3m,
        fg3a: delta.fg3a,
        ftm: delta.ftm,
        fta: delta.fta,
        orb: delta.orb,
        drb: delta.drb,
        ast: delta.ast,
        stl: delta.stl,
        blk: delta.blk,
        tov: delta.tov,
        pf: delta.pf,
        points: delta.pointsDelta,
      },
      update: {
        ...(delta.fg2m ? { fg2m: { increment: delta.fg2m } } : {}),
        ...(delta.fg2a ? { fg2a: { increment: delta.fg2a } } : {}),
        ...(delta.fg3m ? { fg3m: { increment: delta.fg3m } } : {}),
        ...(delta.fg3a ? { fg3a: { increment: delta.fg3a } } : {}),
        ...(delta.ftm ? { ftm: { increment: delta.ftm } } : {}),
        ...(delta.fta ? { fta: { increment: delta.fta } } : {}),
        ...(delta.orb ? { orb: { increment: delta.orb } } : {}),
        ...(delta.drb ? { drb: { increment: delta.drb } } : {}),
        ...(delta.ast ? { ast: { increment: delta.ast } } : {}),
        ...(delta.stl ? { stl: { increment: delta.stl } } : {}),
        ...(delta.blk ? { blk: { increment: delta.blk } } : {}),
        ...(delta.tov ? { tov: { increment: delta.tov } } : {}),
        ...(delta.pf ? { pf: { increment: delta.pf } } : {}),
        ...(delta.pointsDelta
          ? { points: { increment: delta.pointsDelta } }
          : {}),
      },
    });

    const scores = await recomputeGameScoresFromEvents(
      tx,
      gameId,
      game.homeLeagueTeamId,
      game.awayLeagueTeamId,
    );
    await tx.game.update({
      where: { id: gameId },
      data: {
        currentPeriod: period,
        homeScore: scores.homeScore,
        awayScore: scores.awayScore,
      },
    });
  });

  return getAdminScoresheet(leagueEditionId, gameId, "EVENT_RECORDED", scope);
}

async function deleteEvent(
  leagueEditionId: number,
  gameId: number,
  eventId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  await runReadCommittedTransaction(async (tx) => {
    await lockGame(tx, gameId, leagueEditionId);
    const game = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!game) throw new AppError(404, messages.error.game.notFound);

    const deps = await loadScoresheetDependencies(leagueEditionId, game, tx);
    throwLiveLock(
      evaluateLiveLock({
        status: game.status as GameStatus,
        leagueStatus: leagueEdition.status,
        bracketExists: game.groupId !== null && deps.bracketExists,
        dependentStarted: deps.dependentStarted,
      }),
    );

    const event = await tx.gameEvent.findFirst({
      where: { id: eventId, gameId },
    });
    if (!event) throw new AppError(404, messages.error.scoresheet.eventNotFound);

    if (event.eventType === "SUB_IN" || event.eventType === "SUB_OUT") {
      throw new AppError(409, messages.error.scoresheet.subEventNotDeletable);
    }

    await tx.gameEvent.delete({ where: { id: event.id } });

    const delta = getEventDelta(event.eventType as StatEventType);
    const stat = await tx.playerGameStat.findUnique({
      where: {
        gameId_leagueTeamMemberId: {
          gameId,
          leagueTeamMemberId: event.leagueTeamMemberId,
        },
      },
    });
    if (stat) {
      const next = {
        fg2m: Math.max(0, stat.fg2m - delta.fg2m),
        fg2a: Math.max(0, stat.fg2a - delta.fg2a),
        fg3m: Math.max(0, stat.fg3m - delta.fg3m),
        fg3a: Math.max(0, stat.fg3a - delta.fg3a),
        ftm: Math.max(0, stat.ftm - delta.ftm),
        fta: Math.max(0, stat.fta - delta.fta),
        orb: Math.max(0, stat.orb - delta.orb),
        drb: Math.max(0, stat.drb - delta.drb),
        ast: Math.max(0, stat.ast - delta.ast),
        stl: Math.max(0, stat.stl - delta.stl),
        blk: Math.max(0, stat.blk - delta.blk),
        tov: Math.max(0, stat.tov - delta.tov),
        pf: Math.max(0, stat.pf - delta.pf),
      };
      await tx.playerGameStat.update({
        where: { id: stat.id },
        data: {
          ...next,
          points: computePoints(next),
        },
      });
    }

    const scores = await recomputeGameScoresFromEvents(
      tx,
      gameId,
      game.homeLeagueTeamId,
      game.awayLeagueTeamId,
    );
    await tx.game.update({
      where: { id: gameId },
      data: {
        homeScore: scores.homeScore,
        awayScore: scores.awayScore,
      },
    });
  });

  return getAdminScoresheet(leagueEditionId, gameId, "EVENT_DELETED", scope);
}

async function finishFromScoresheet(
  leagueEditionId: number,
  gameId: number,
  input: { resultNote?: string | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const [editionRes, preGameRes] = await Promise.allSettled([
    loadCompetitionEdition(leagueEditionId, {
      organizerId: organizerIdFromScope(scope),
    }),
    loadGame(leagueEditionId, gameId),
  ]);
  const leagueEdition = unwrap(editionRes);
  const preGame = unwrap(preGameRes);

  await runReadCommittedTransaction(async (tx) => {
    if (preGame.bracketSeriesId !== null) {
      const ref = await tx.bracketSeries.findUnique({
        where: { id: preGame.bracketSeriesId },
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

    await lockGame(tx, gameId, leagueEditionId);
    const freshGame = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!freshGame) throw new AppError(404, messages.error.game.notFound);

    const deps = await loadScoresheetDependencies(
      leagueEditionId,
      freshGame,
      tx,
    );
    throwLiveLock(
      evaluateLiveLock({
        status: freshGame.status as GameStatus,
        leagueStatus: leagueEdition.status,
        bracketExists: freshGame.groupId !== null && deps.bracketExists,
        dependentStarted: deps.dependentStarted,
      }),
    );

    if (freshGame.bracketSeriesId !== null) {
      const series = await tx.bracketSeries.findUnique({
        where: { id: freshGame.bracketSeriesId },
        select: { winnerLeagueTeamId: true },
      });
      if (series?.winnerLeagueTeamId !== null) {
        throw new AppError(409, messages.error.game.seriesAlreadyDecided);
      }
    }

    const homeScore = freshGame.homeScore ?? 0;
    const awayScore = freshGame.awayScore ?? 0;
    const scoreCheck = evaluateNormalResult(homeScore, awayScore);
    if (!scoreCheck.allowed) {
      throw new AppError(
        400,
        scoreCheck.reason === "TIE_NOT_ALLOWED"
          ? messages.error.game.tieNotAllowed
          : messages.error.game.scoreInvalid,
      );
    }

    await tx.game.update({
      where: { id: gameId },
      data: {
        status: "FINISHED",
        resultType: "NORMAL",
        homeScore,
        awayScore,
        forfeitLeagueTeamId: null,
        cancelReason: null,
        resultNote: input.resultNote ?? null,
      },
    });

    await tx.playerGameStat.updateMany({
      where: { gameId, isOnCourt: true },
      data: { isOnCourt: false },
    });

    if (freshGame.bracketSeriesId !== null) {
      await syncBracketSeriesProgression(tx, freshGame.bracketSeriesId);
    }
  });

  return getAdminScoresheet(leagueEditionId, gameId, "GAME_FINISHED", scope);
}

async function saveManualStats(
  leagueEditionId: number,
  gameId: number,
  input: { stats: ManualStatRowInput[] },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  await runReadCommittedTransaction(async (tx) => {
    await lockGame(tx, gameId, leagueEditionId);
    const game = await tx.game.findFirst({
      where: { id: gameId, leagueEditionId },
      include: gameInclude,
    });
    if (!game) throw new AppError(404, messages.error.game.notFound);

    throwStatsLock(
      evaluateStatsLock({
        status: game.status as GameStatus,
        resultType: game.resultType as GameResultType | null,
        leagueStatus: leagueEdition.status,
      }),
    );

    const [players, existingStats] = await Promise.all([
      loadTeamEligiblePlayers([game.homeLeagueTeamId, game.awayLeagueTeamId], tx),
      loadGameStats(gameId, tx),
    ]);
    const existingMemberIds = new Set(
      existingStats.map((s) => s.leagueTeamMemberId),
    );
    const allowedById = new Map(
      players
        .filter((p) => p.status === "ACTIVE" || existingMemberIds.has(p.id))
        .map((p) => [p.id, p]),
    );

    for (const row of input.stats) {
      if (!allowedById.has(row.leagueTeamMemberId)) {
        throw new AppError(409, messages.error.scoresheet.playerNotInGame);
      }
    }

    for (const row of input.stats) {
      const player = allowedById.get(row.leagueTeamMemberId)!;
      const points = computePoints(row);
      const counters = {
        fg2m: row.fg2m,
        fg2a: row.fg2a,
        fg3m: row.fg3m,
        fg3a: row.fg3a,
        ftm: row.ftm,
        fta: row.fta,
        orb: row.orb,
        drb: row.drb,
        ast: row.ast,
        stl: row.stl,
        blk: row.blk,
        tov: row.tov,
        pf: row.pf,
        points,
        isOnCourt: false,
        ...(row.isStarter !== undefined ? { isStarter: row.isStarter } : {}),
      };
      await tx.playerGameStat.upsert({
        where: {
          gameId_leagueTeamMemberId: {
            gameId,
            leagueTeamMemberId: row.leagueTeamMemberId,
          },
        },
        create: {
          gameId,
          leagueTeamId: player.leagueTeamId,
          leagueTeamMemberId: row.leagueTeamMemberId,
          ...counters,
        },
        update: counters,
      });
    }
  });

  return getAdminScoresheet(leagueEditionId, gameId, "STATS_SAVED", scope);
}

export default {
  getAdminScoresheet,
  updateLineup,
  updatePeriod,
  recordEvent,
  deleteEvent,
  finishFromScoresheet,
  saveManualStats,
};
