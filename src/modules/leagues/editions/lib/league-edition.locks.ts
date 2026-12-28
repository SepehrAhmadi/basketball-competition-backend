import prisma from "../../../../config/db.config.ts";
import { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import { activeLeagueTeamWhere } from "./league-edition.mapper.ts";
import {
  emptyEditionLockFacts,
  type EditionLockFacts,
} from "./league-edition.advisories.ts";

export async function loadEditionLockFacts(
  editionIds: number[],
): Promise<Map<number, EditionLockFacts>> {
  const facts = new Map<number, EditionLockFacts>();
  if (editionIds.length === 0) return facts;
  for (const id of editionIds) facts.set(id, emptyEditionLockFacts());

  const [teams, games, brackets, pendingRequests] = await Promise.all([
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
                role: "PLAYER",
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
    prisma.bracket.findMany({
      where: { leagueEditionId: { in: editionIds } },
      select: { leagueEditionId: true },
    }),
    prisma.leagueRegistrationRequest.groupBy({
      by: ["leagueEditionId", "direction"],
      where: { leagueEditionId: { in: editionIds }, status: "PENDING" },
      _count: { _all: true },
    }),
  ]);

  for (const team of teams) {
    const entry = facts.get(team.leagueEditionId)!;
    entry.activeTeams += 1;
    entry.playerCountsPerTeam.push(team._count.members);
    if (team._count.members > entry.maxPlayersInAnyTeam) {
      entry.maxPlayersInAnyTeam = team._count.members;
    }
  }
  for (const game of games)
    facts.get(game.leagueEditionId)!.gameCount = game._count._all;
  for (const bracket of brackets)
    facts.get(bracket.leagueEditionId)!.hasBracket = true;
  for (const req of pendingRequests) {
    const entry = facts.get(req.leagueEditionId)!;
    if (req.direction === "CLUB_REQUEST") {
      entry.pendingRequestsCount += req._count._all;
    } else {
      entry.pendingInvitesCount += req._count._all;
    }
  }
  return facts;
}

export async function loadEditionLockFact(
  editionId: number,
): Promise<EditionLockFacts> {
  const facts = await loadEditionLockFacts([editionId]);
  return facts.get(editionId)!;
}

// Global lock order: league_editions -> league_teams -> league_groups.
// Locks the given league_editions row until the transaction ends.
export async function lockLeagueEdition(
  tx: TransactionClient,
  editionId: number,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM league_editions WHERE id = ${editionId} FOR UPDATE`,
  );
}

// Lock order: league_teams after league_editions, before league_groups.
// Locks the given league_teams rows until the transaction ends.
// IDs are sorted so every transaction locks in the same order.
export async function lockLeagueTeams(
  tx: TransactionClient,
  leagueTeamIds: number[],
  leagueEditionId: number,
): Promise<void> {
  const ids = [...new Set(leagueTeamIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM league_teams WHERE id IN (${Prisma.join(ids)}) AND league_edition_id = ${leagueEditionId} ORDER BY id FOR UPDATE`,
  );
}