import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import {
  loadCompetitionEdition,
  unwrap,
  type CompetitionEdition,
} from "../../lib/competition.access.ts";
import { isLeagueFinished } from "../../../leagues/editions/lib/league-edition.rules.ts";
import { gameInclude } from "./games.queries.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import {
  getGamesLockReason,
  type GameAction,
  type GameActionDenial,
} from "./games.rules.ts";


export function assertGamesCreatable(leagueEdition: CompetitionEdition): void {
  const reason = getGamesLockReason({
    status: leagueEdition.status,
    format: leagueEdition.format,
  });
  switch (reason) {
    case null:
      return;
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.game.leagueNotActive);
    case "FORMAT_NOT_SET":
      throw new AppError(409, messages.error.game.formatRequired);
  }
}

export function throwGameDenial(
  action: GameAction,
  reason: GameActionDenial | null,
): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.game.leagueNotActive);
    case "HAS_REPLACEMENT":
      throw new AppError(409, messages.error.game.hasReplacement);
    case "STATUS_LOCKED":
      if (action === "schedule")
        throw new AppError(409, messages.error.game.scheduleLocked);
      if (action === "delete")
        throw new AppError(409, messages.error.game.deleteNotAllowed);
      throw new AppError(409, messages.error.game.statusLocked);
    case "BRACKET_EXISTS":
      throw new AppError(409, messages.error.game.bracketExists);
    case "DEPENDENT_STARTED":
      throw new AppError(409, messages.error.game.dependentStarted);
  }
}

export async function loadGame(leagueEditionId: number, gameId: number) {
  const game = await prisma.game.findFirst({
    where: { id: gameId, leagueEditionId },
    include: gameInclude,
  });
  if (!game) throw new AppError(404, messages.error.game.notFound);
  return game;
}

export async function loadRescheduleSource(
  leagueEditionId: number,
  rescheduledFromGameId: number,
  homeLeagueTeamId: number,
  awayLeagueTeamId: number,
  client: typeof prisma | TransactionClient = prisma,
) {
  const source = await client.game.findFirst({
    where: { id: rescheduledFromGameId, leagueEditionId },
    select: {
      id: true,
      leagueEditionId: true,
      groupId: true,
      bracketSeriesId: true,
      gameNumberInSeries: true,
      status: true,
      homeLeagueTeamId: true,
      awayLeagueTeamId: true,
      rescheduledTo: { select: { id: true } },
    },
  });
  if (!source) throw new AppError(404, messages.error.game.notFound);
  const samePair =
    (source.homeLeagueTeamId === homeLeagueTeamId &&
      source.awayLeagueTeamId === awayLeagueTeamId) ||
    (source.homeLeagueTeamId === awayLeagueTeamId &&
      source.awayLeagueTeamId === homeLeagueTeamId);
  if (source.status !== "CANCELED" || !samePair)
    throw new AppError(409, messages.error.game.rescheduleSourceInvalid);
  if (source.rescheduledTo !== null)
    throw new AppError(409, messages.error.game.alreadyRescheduled);
  return source;
}

export async function loadGameWriteContext(
  leagueEditionId: number,
  gameId: number,
  options?: { organizerId?: number },
) {
  const [leagueEdition, game] = await Promise.allSettled([
    loadCompetitionEdition(leagueEditionId, options),
    loadGame(leagueEditionId, gameId),
  ]);
  const loadedLeagueEdition = unwrap(leagueEdition);
  if (isLeagueFinished(loadedLeagueEdition.status))
    throw new AppError(409, messages.error.leagueEdition.finishedLocked);
  return { leagueEdition: loadedLeagueEdition, game: unwrap(game) };
}
