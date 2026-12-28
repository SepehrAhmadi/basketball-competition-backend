import prisma from "../../../../config/db.config.ts";
import { messages } from "../../../../language/message.ts";
import { formatMessage } from "../../../../shared/advisory.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import { lockBracketSeries } from "../../lib/competition.locks.ts";
import { evaluateSeriesOutcome } from "./brackets.rules.ts";

/**
 * Checks if the next dependent series already has any non-canceled game,
 * meaning results of this series can no longer be edited or cleared.
 */
export async function hasDependentSeriesGames(
  client: typeof prisma | TransactionClient,
  bracketSeriesId: number,
): Promise<boolean> {
  const series = await client.bracketSeries.findUnique({
    where: { id: bracketSeriesId },
    select: { nextSeriesId: true },
  });
  if (!series?.nextSeriesId) return false;
  const count = await client.game.count({
    where: {
      bracketSeriesId: series.nextSeriesId,
      status: { not: "CANCELED" },
    },
  });
  return count > 0;
}

/**
 * Leaf progression helper called inside the same transaction after entering or
 * clearing a bracket game's result (never imports from `games/`).
 */
export async function syncBracketSeriesProgression(
  tx: TransactionClient,
  bracketSeriesId: number,
): Promise<void> {
  const ref = await tx.bracketSeries.findUnique({
    where: { id: bracketSeriesId },
    select: { id: true, bracketId: true, nextSeriesId: true },
  });
  if (!ref) return;

  const lockIds = ref.nextSeriesId
    ? [ref.id, ref.nextSeriesId]
    : [ref.id];
  await lockBracketSeries(tx, lockIds, ref.bracketId);

  const series = await tx.bracketSeries.findUnique({
    where: { id: bracketSeriesId },
    select: {
      id: true,
      teamALeagueTeamId: true,
      teamBLeagueTeamId: true,
      teamASeed: true,
      teamBSeed: true,
      nextSeriesId: true,
      feedsIntoSlot: true,
      round: { select: { bestOf: true } },
      games: {
        where: { status: "FINISHED" },
        select: {
          homeLeagueTeamId: true,
          awayLeagueTeamId: true,
          homeScore: true,
          awayScore: true,
        },
      },
    },
  });
  if (!series) return;

  const finishedGames = series.games
    .filter(
      (g): g is typeof g & { homeScore: number; awayScore: number } =>
        g.homeScore !== null && g.awayScore !== null,
    );

  const outcome = evaluateSeriesOutcome({
    bestOf: series.round.bestOf,
    teamALeagueTeamId: series.teamALeagueTeamId,
    teamBLeagueTeamId: series.teamBLeagueTeamId,
    finishedGames,
  });

  await tx.bracketSeries.update({
    where: { id: series.id },
    data: { winnerLeagueTeamId: outcome.winnerLeagueTeamId },
  });

  if (series.nextSeriesId && series.feedsIntoSlot) {
    const winnerSeed =
      outcome.winnerLeagueTeamId === null
        ? null
        : outcome.winnerLeagueTeamId === series.teamALeagueTeamId
          ? series.teamASeed
          : series.teamBSeed;
    const data =
      series.feedsIntoSlot === "A"
        ? {
            teamALeagueTeamId: outcome.winnerLeagueTeamId,
            teamASeed: winnerSeed,
          }
        : {
            teamBLeagueTeamId: outcome.winnerLeagueTeamId,
            teamBSeed: winnerSeed,
          };
    await tx.bracketSeries.update({
      where: { id: series.nextSeriesId },
      data,
    });
  }

  if (outcome.winnerLeagueTeamId !== null) {
    const cancelReason = formatMessage(
      messages.system.seriesDecidedCancelReason,
      {
        winsA: Math.max(outcome.winsA, outcome.winsB),
        winsB: Math.min(outcome.winsA, outcome.winsB),
      },
    );
    await tx.game.updateMany({
      where: {
        bracketSeriesId: series.id,
        status: "SCHEDULED",
      },
      data: {
        status: "CANCELED",
        cancelReason,
      },
    });
  }
}
