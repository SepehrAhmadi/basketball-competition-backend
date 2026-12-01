import prisma from "../../../../config/db.config.ts";
import { activeLeagueTeamWhere } from "./league-edition.mapper.ts";
import {
  emptyEditionLockFacts,
  type EditionLockFacts,
} from "./league-edition.lock-builder.ts";

export async function loadEditionLockFacts(
  editionIds: number[],
): Promise<Map<number, EditionLockFacts>> {
  const facts = new Map<number, EditionLockFacts>();
  if (editionIds.length === 0) return facts;
  for (const id of editionIds) facts.set(id, emptyEditionLockFacts());

  const [teams, games] = await Promise.all([
    prisma.leagueTeam.findMany({
      where: {
        ...activeLeagueTeamWhere(),
        leagueEditionId: { in: editionIds },
      },
      select: {
        leagueEditionId: true,
        _count: {
          select: {
            members: {
              where: {
                status: "ACTIVE",
                teamSeasonMember: { role: "PLAYER" },
              },
            },
          },
        },
      },
    }),
    prisma.game.groupBy({
      by: ["leagueEditionId"],
      where: { leagueEditionId: { in: editionIds } },
      _count: { _all: true },
    }),
  ]);

  for (const team of teams) {
    const entry = facts.get(team.leagueEditionId)!;
    entry.activeTeams += 1;
    entry.playerCountsPerTeam.push(team._count.members);
  }
  for (const game of games)
    facts.get(game.leagueEditionId)!.gameCount = game._count._all;
  return facts;
}

export async function loadEditionLockFact(
  editionId: number,
): Promise<EditionLockFacts> {
  const facts = await loadEditionLockFacts([editionId]);
  return facts.get(editionId)!;
}