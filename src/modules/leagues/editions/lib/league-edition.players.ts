import prisma from "../../../../config/db.config.ts";

/**
 * Player userIds already registered in another ACTIVE team of the same
 * edition. Reads directly from snapshot columns on `league_team_members`.
 */
export async function findPlayerUserIdsInOtherTeams(
  leagueEditionId: number,
  excludeLeagueTeamId: number,
  userIds: number[],
): Promise<Set<number>> {
  if (userIds.length === 0) return new Set();
  const rows = await prisma.leagueTeamMember.findMany({
    where: {
      status: "ACTIVE",
      role: "PLAYER",
      userId: { in: userIds },
      leagueTeam: {
        leagueEditionId,
        status: "ACTIVE",
        id: { not: excludeLeagueTeamId },
      },
    },
    select: { userId: true },
  });
  return new Set(rows.map((r) => r.userId));
}
