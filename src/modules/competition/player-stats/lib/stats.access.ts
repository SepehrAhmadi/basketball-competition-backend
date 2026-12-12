import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import { hasDependentSeriesGames } from "../../brackets/lib/brackets.progression.ts";
import type { LiveLockReason, StatsLockReason } from "./stats.rules.ts";

export function throwLiveLock(reason: LiveLockReason): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "LEAGUE_NOT_ACTIVE":
      throw new AppError(409, messages.error.game.leagueNotActive);
    case "NOT_LIVE":
      throw new AppError(409, messages.error.scoresheet.notLive);
    case "BRACKET_EXISTS":
      throw new AppError(409, messages.error.game.bracketExists);
    case "DEPENDENT_STARTED":
      throw new AppError(409, messages.error.game.dependentStarted);
  }
}

export function throwStatsLock(reason: StatsLockReason): void {
  if (reason === null) return;
  switch (reason) {
    case "FINISHED":
      throw new AppError(409, messages.error.leagueEdition.finishedLocked);
    case "STATS_ONLY_FOR_FINISHED":
      throw new AppError(409, messages.error.scoresheet.statsOnlyForFinished);
    case "FORFEIT_GAME":
      throw new AppError(409, messages.error.scoresheet.forfeitNoStats);
  }
}

export async function loadScoresheetDependencies(
  leagueEditionId: number,
  game: { groupId: number | null; bracketSeriesId: number | null },
  client: typeof prisma | TransactionClient = prisma,
): Promise<{ bracketExists: boolean; dependentStarted: boolean }> {
  const [bracketCount, dependentStarted] = await Promise.all([
    game.groupId !== null
      ? client.bracket.count({ where: { leagueEditionId } })
      : Promise.resolve(0),
    game.bracketSeriesId !== null
      ? hasDependentSeriesGames(client, game.bracketSeriesId)
      : Promise.resolve(false),
  ]);
  return { bracketExists: bracketCount > 0, dependentStarted };
}
