import prisma from "../../../../config/db.config.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";

export function buildStalePendingWhere(
  now: Date = new Date(),
  extraWhere?: Prisma.MembershipRequestWhereInput,
): Prisma.MembershipRequestWhereInput {
  const todayStart = tehranDayStart(now);
  const staleCondition: Prisma.MembershipRequestWhereInput = {
    status: "PENDING",
    OR: [
      { expiresAt: { lte: now } },
      { season: { isActive: false } },
      { season: { endDate: { lt: todayStart } } },
    ],
  };

  return extraWhere ? { AND: [staleCondition, extraWhere] } : staleCondition;
}

export async function expireStaleMembershipRequests(
  now: Date = new Date(),
  extraWhere?: Prisma.MembershipRequestWhereInput,
): Promise<number> {
  const result = await prisma.membershipRequest.updateMany({
    where: buildStalePendingWhere(now, extraWhere),
    data: { status: "EXPIRED", pendingKey: null },
  });
  return result.count;
}
