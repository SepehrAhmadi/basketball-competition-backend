import prisma from "../../../config/db.config.ts";
import type { UpsertRefereeInput } from "./referees.validation.ts";

async function getOwnProfile(userId: number) {
  return prisma.referee.findUnique({ where: { userId } });
}

// userId comes from the verified token only; it is never read from the body.
async function upsertOwnProfile(userId: number, data: UpsertRefereeInput) {
  return prisma.referee.upsert({
    where: { userId },
    create: { ...data, userId },
    update: data,
  });
}

export default { getOwnProfile, upsertOwnProfile };
