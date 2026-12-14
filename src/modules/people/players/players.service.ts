import prisma from "../../../config/db.config.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type { PlayerPosition } from "../../../prisma/generated/prisma/enums.ts";
import {
  mapPlayerPositionEntries,
  sortPlayerPositions,
} from "../../../shared/player-positions.ts";
import type { TransactionClient } from "../../../shared/transaction.ts";
import type { UpsertPlayerInput } from "./players.validation.ts";

const playerInclude = {
  positions: { select: { position: true } },
} satisfies Prisma.PlayerInclude;

type PlayerWithPositions = Prisma.PlayerGetPayload<{
  include: typeof playerInclude;
}>;

function toPlayerProfile(player: PlayerWithPositions) {
  return {
    id: player.id,
    userId: player.userId,
    photoUrl: player.photoUrl,
    height:
      player.height !== null && player.height !== undefined
        ? Number(player.height)
        : null,
    positions: mapPlayerPositionEntries(player.positions),
    createdAt: player.createdAt,
  };
}

async function syncPlayerPositions(
  tx: TransactionClient,
  playerId: number,
  positions: readonly PlayerPosition[],
): Promise<void> {
  const current = await tx.playerPositionEntry.findMany({
    where: { playerId },
    select: { position: true },
  });
  const currentSet = new Set(current.map((entry) => entry.position));
  const nextSet = new Set(sortPlayerPositions(positions));

  const toRemove = [...currentSet].filter((pos) => !nextSet.has(pos));
  const toAdd = [...nextSet].filter((pos) => !currentSet.has(pos));

  if (toRemove.length > 0) {
    await tx.playerPositionEntry.deleteMany({
      where: { playerId, position: { in: toRemove } },
    });
  }
  if (toAdd.length > 0) {
    await tx.playerPositionEntry.createMany({
      data: toAdd.map((position) => ({ playerId, position })),
    });
  }
}

async function getOwnProfile(userId: number) {
  const player = await prisma.player.findUnique({
    where: { userId },
    include: playerInclude,
  });
  return player ? toPlayerProfile(player) : null;
}

// userId comes from the verified token only; it is never read from the body.
async function upsertOwnProfile(userId: number, data: UpsertPlayerInput) {
  const { positions, ...scalarData } = data;

  const saved = await prisma.$transaction(async (tx) => {
    const player = await tx.player.upsert({
      where: { userId },
      create: { ...scalarData, userId },
      update: scalarData,
    });

    if (positions !== undefined) {
      await syncPlayerPositions(tx, player.id, positions);
    }

    return tx.player.findUniqueOrThrow({
      where: { id: player.id },
      include: playerInclude,
    });
  });

  return toPlayerProfile(saved);
}

export default { getOwnProfile, upsertOwnProfile };
