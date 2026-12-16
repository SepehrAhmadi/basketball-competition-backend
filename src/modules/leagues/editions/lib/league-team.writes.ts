import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import { leagueTeamListInclude } from "./league-edition.mapper.ts";
import { addHeadCoachToLeagueRoster } from "./league-edition.head-coach-sync.ts";

/**
 * Shared write core for activating a team in a league edition inside an
 * already-locked transaction (caller MUST acquire `lockLeagueEdition` first).
 */
export async function createOrReactivateLeagueTeamInTx(
  tx: TransactionClient,
  params: { leagueEditionId: number; teamId: number; seasonId: number },
) {
  const existing = await tx.leagueTeam.findUnique({
    where: {
      leagueEditionId_teamId: {
        leagueEditionId: params.leagueEditionId,
        teamId: params.teamId,
      },
    },
  });
  if (existing?.status === "ACTIVE") {
    throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);
  }

  const leagueTeamId = existing
    ? (
        await tx.leagueTeam.update({
          where: { id: existing.id },
          data: {
            status: "ACTIVE",
            reminder48hSentAt: null,
            reminder24hSentAt: null,
            deadlineIncompleteNotifiedAt: null,
          },
        })
      ).id
    : (
        await tx.leagueTeam.create({
          data: {
            leagueEditionId: params.leagueEditionId,
            teamId: params.teamId,
            status: "ACTIVE",
          },
        })
      ).id;

  await addHeadCoachToLeagueRoster(tx, {
    leagueTeamId,
    teamId: params.teamId,
    seasonId: params.seasonId,
  });

  return tx.leagueTeam.findUniqueOrThrow({
    where: { id: leagueTeamId },
    include: leagueTeamListInclude,
  });
}
