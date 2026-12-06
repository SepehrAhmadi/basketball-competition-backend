import prisma from "../../../config/db.config.ts";
import type { UpsertPlayerInput } from "./players.validation.ts";

async function getOwnProfile(userId: number) {
  return prisma.player.findUnique({ where: { userId } });
}

// userId comes from the verified token only; it is never read from the body.
async function upsertOwnProfile(userId: number, data: UpsertPlayerInput) {
  return prisma.player.upsert({
    where: { userId },
    create: { ...data, userId },
    update: data,
  });
}

export default { getOwnProfile, upsertOwnProfile };
