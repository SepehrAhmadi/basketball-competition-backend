import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type { TransactionClient } from "../../../shared/transaction.ts";

// Global lock order:
// league_teams -> league_groups -> league_brackets -> bracket_series -> games.
// Locks the given rows until the transaction ends; IDs are sorted so every
// transaction acquires locks in the same order.
export async function lockGroups(
  tx: TransactionClient,
  groupIds: number[],
  leagueEditionId: number,
): Promise<void> {
  const ids = [...new Set(groupIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM league_groups WHERE id IN (${Prisma.join(ids)}) AND league_edition_id = ${leagueEditionId} ORDER BY id FOR UPDATE`,
  );
}

export async function lockBracket(
  tx: TransactionClient,
  bracketId: number,
  leagueEditionId: number,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM league_brackets WHERE id = ${bracketId} AND league_edition_id = ${leagueEditionId} FOR UPDATE`,
  );
}

export async function lockBracketSeries(
  tx: TransactionClient,
  seriesIds: number[],
  bracketId: number,
): Promise<void> {
  const ids = [...new Set(seriesIds)].sort((a, b) => a - b);
  if (ids.length === 0) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM bracket_series WHERE id IN (${Prisma.join(ids)}) AND bracket_id = ${bracketId} ORDER BY id FOR UPDATE`,
  );
}

export async function lockGame(
  tx: TransactionClient,
  gameId: number,
  leagueEditionId: number,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT id FROM games WHERE id = ${gameId} AND league_edition_id = ${leagueEditionId} FOR UPDATE`,
  );
}
