import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import { isGroupedFormat } from "../../format/lib/format.rules.ts";
import {
  loadActiveLeagueTeam,
  loadCompetitionEdition,
  unwrap,
  type CompetitionEdition,
} from "../../lib/competition.access.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
import { lockGroups } from "../../lib/competition.locks.ts";
import { lockLeagueTeams } from "../../../leagues/editions/lib/league-edition.locks.ts";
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
  loadPairGames,
  type GameRow,
  type GamesListQuery,
} from "../lib/games.queries.ts";
import { toAdminGameItem } from "../lib/games.mapper.ts";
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

interface CreateGameInput {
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
  const pairGames = await loadPairGames(leagueEdition.id, rows);
  return notSwappedGameIds(pairGames, leagueEdition.groupRoundType);
}

function toItem(
  leagueEdition: CompetitionEdition,
  row: GameRow,
  notSwappedIds: ReadonlySet<number>,
) {
  return toAdminGameItem(row, {
    leagueStatus: leagueEdition.status,
    leagueStartDate: leagueEdition.startDate,
    leagueEndDate: leagueEdition.endDate,
    notSwappedIds,
  });
}

async function toItemWithPairs(leagueEdition: CompetitionEdition, row: GameRow) {
  return toItem(leagueEdition, row, await notSwappedFor(leagueEdition, [row]));
}


function emptySummary() {
  return {
    byStatus: { SCHEDULED: 0, LIVE: 0, FINISHED: 0, CANCELED: 0 },
    resultPending: 0,
    unfinished: 0,
    issues: [],
  };
}

async function listGames(leagueEditionId: number, query: GamesListQuery) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId);
  const lock = buildGamesLock(
    getGamesLockReason({ status: leagueEdition.status, format: leagueEdition.format }),
  );
  const header = { edition: toEditionSummary(leagueEdition), lock };
  if (!isGroupedFormat(leagueEdition.format)) {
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
  const notSwappedIds = await notSwappedFor(leagueEdition, rows);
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
    items: rows.map((row) => toItem(leagueEdition, row, notSwappedIds)),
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

async function getGame(leagueEditionId: number, gameId: number) {
  const [leagueEdition, game] = await Promise.allSettled([
    loadCompetitionEdition(leagueEditionId),
    loadGame(leagueEditionId, gameId),
  ]);
  const loadedEdition = unwrap(leagueEdition);
  return toItemWithPairs(loadedEdition, unwrap(game));
}

async function createGame(leagueEditionId: number, input: CreateGameInput) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId);
  assertGamesCreatable(leagueEdition);

  const [home, away] = await Promise.allSettled([
    loadActiveLeagueTeam(leagueEditionId, input.homeLeagueTeamId),
    loadActiveLeagueTeam(leagueEditionId, input.awayLeagueTeamId),
  ]);
  unwrap(home);
  unwrap(away);

  if (input.homeLeagueTeamId === input.awayLeagueTeamId)
    throw new AppError(400, messages.error.game.sameTeam);

  let result: { created: GameRow; existingPair: PairGame[] };
  try {
    result = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueTeams(tx, [input.homeLeagueTeamId, input.awayLeagueTeamId]);
      const activeTeamCount = await tx.leagueTeam.count({
        where: {
          id: { in: [input.homeLeagueTeamId, input.awayLeagueTeamId] },
          leagueEditionId,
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
            group: { leagueEditionId },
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
      await lockGroups(tx, [groupId]);
      // Re-read: a team may have moved while waiting for the lock.
      const locked = await loadMemberships();
      if (
        locked.length !== 2 ||
        locked.some((m) => m.groupId !== groupId)
      )
        throw new AppError(409, messages.error.group.teamAssignConflict);

      const existingPair = await loadPairGames(
        leagueEditionId,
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
        await loadRescheduleSource(
          leagueEditionId,
          input.rescheduledFromGameId,
          input.homeLeagueTeamId,
          input.awayLeagueTeamId,
          tx,
        );
      }
      const created = await tx.game.create({
        data: {
          leagueEditionId,
          groupId,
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
  return toItem(leagueEdition, result.created, notSwappedIds);
}

async function updateSchedule(
  leagueEditionId: number,
  gameId: number,
  input: { scheduledDate?: string | null; scheduledTime?: string | null },
) {
  const { leagueEdition, game } = await loadGameWriteContext(leagueEditionId, gameId);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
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
  return toItemWithPairs(leagueEdition, updated);
}

async function updateStatus(
  leagueEditionId: number,
  gameId: number,
  input: { status: "LIVE" | "CANCELED"; cancelReason?: string | null },
) {
  const { leagueEdition, game } = await loadGameWriteContext(leagueEditionId, gameId);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
  });
  if (input.status === "LIVE") throwGameDenial("start", actions.start);
  else throwGameDenial("cancel", actions.cancel);
  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: input.status,
      ...(input.status === "CANCELED"
        ? { cancelReason: input.cancelReason ?? null }
        : {}),
    },
    include: gameInclude,
  });
  return toItemWithPairs(leagueEdition, updated);
}

async function enterResult(
  leagueEditionId: number,
  gameId: number,
  input: ResultInput,
) {
  const { leagueEdition, game } = await loadGameWriteContext(leagueEditionId, gameId);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
  });
  throwGameDenial("result", actions.result);
  const built = buildResultData(input, {
    homeLeagueTeamId: game.homeLeagueTeamId,
    awayLeagueTeamId: game.awayLeagueTeamId,
  });
  if (!built.ok)
    throw new AppError(400, RESULT_DENIAL_MESSAGES[built.reason]);
  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      ...built.data,
      status: "FINISHED",
      cancelReason: null,
      resultNote: input.resultNote ?? null,
    },
    include: gameInclude,
  });
  return toItemWithPairs(leagueEdition, updated);
}

async function clearResult(leagueEditionId: number, gameId: number) {
  const { leagueEdition, game } = await loadGameWriteContext(leagueEditionId, gameId);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
  });
  throwGameDenial("result", actions.result);
  if (game.status !== "FINISHED")
    throw new AppError(409, messages.error.game.noResultToClear);
  const updated = await prisma.game.update({
    where: { id: gameId },
    data: {
      status: "SCHEDULED",
      homeScore: null,
      awayScore: null,
      resultType: null,
      forfeitLeagueTeamId: null,
      resultNote: null,
    },
    include: gameInclude,
  });
  return toItemWithPairs(leagueEdition, updated);
}

async function deleteGame(leagueEditionId: number, gameId: number) {
  const { leagueEdition, game } = await loadGameWriteContext(leagueEditionId, gameId);
  const actions = evaluateGameActions({
    status: game.status,
    leagueStatus: leagueEdition.status,
    hasReplacement: game.rescheduledTo !== null,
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
