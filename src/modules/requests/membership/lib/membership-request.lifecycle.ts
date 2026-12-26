import prisma from "../../../../config/db.config.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";

export function buildStalePendingWhere(
  now: Date = new Date(),
  extraWhere?: Prisma.MembershipRequestWhereInput,
): Prisma.MembershipRequestWhereInput {
  const staleCondition: Prisma.MembershipRequestWhereInput = {
    status: "PENDING",
    expiresAt: { lte: now },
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
