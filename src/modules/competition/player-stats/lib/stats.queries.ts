import prisma from "../../../../config/db.config.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";

export const eligiblePlayerSelect = {
  id: true,
  leagueTeamId: true,
  status: true,
  teamSeasonMember: {
    select: {
      id: true,
      jerseyNumber: true,
      status: true,
      role: true,
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          birthDate: true,
          player: {
            select: {
              photoUrl: true,
              height: true,
              positions: { select: { position: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.LeagueTeamMemberSelect;

export type EligiblePlayerRow = Prisma.LeagueTeamMemberGetPayload<{
  select: typeof eligiblePlayerSelect;
}>;

export function loadTeamEligiblePlayers(
  leagueTeamIds: number[],
  client: typeof prisma | TransactionClient = prisma,
) {
  return client.leagueTeamMember.findMany({
    where: {
      leagueTeamId: { in: leagueTeamIds },
      teamSeasonMember: { role: "PLAYER" },
    },
    select: eligiblePlayerSelect,
  });
}

export function loadGameStats(
  gameId: number,
  client: typeof prisma | TransactionClient = prisma,
) {
  return client.playerGameStat.findMany({
    where: { gameId },
  });
}

export function loadGameEvents(
  gameId: number,
  client: typeof prisma | TransactionClient = prisma,
) {
  return client.gameEvent.findMany({
    where: { gameId },
    orderBy: [{ id: "asc" }],
  });
}

export async function recomputeGameScoresFromEvents(
  tx: TransactionClient,
  gameId: number,
  homeLeagueTeamId: number,
  awayLeagueTeamId: number,
): Promise<{ homeScore: number; awayScore: number }> {
  const grouped = await tx.gameEvent.groupBy({
    by: ["leagueTeamId"],
    where: { gameId },
    _sum: { pointsDelta: true },
  });
  let homeScore = 0;
  let awayScore = 0;
  for (const entry of grouped) {
    const pts = entry._sum.pointsDelta ?? 0;
    if (entry.leagueTeamId === homeLeagueTeamId) homeScore = pts;
    else if (entry.leagueTeamId === awayLeagueTeamId) awayScore = pts;
  }
  return { homeScore, awayScore };
}
