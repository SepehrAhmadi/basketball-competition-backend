import prisma from "../../../config/db.config.ts";
import type { UpsertCoachInput } from "./coaches.validation.ts";

async function getOwnProfile(userId: number) {
  return prisma.coach.findUnique({ where: { userId } });
}

// userId comes from the verified token only; it is never read from the body.
async function upsertOwnProfile(userId: number, data: UpsertCoachInput) {
  return prisma.coach.upsert({
    where: { userId },
    create: { ...data, userId },
    update: data,
  });
}

export default { getOwnProfile, upsertOwnProfile };
