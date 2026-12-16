import prisma from "../../../../config/db.config.ts";
import { createModuleLogger } from "../../../../logger/logger.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";

const lifecycleLogger = createModuleLogger("membership-request-lifecycle");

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

let lifecycleJobRunning = false;

export function startMembershipRequestLifecycleJob(intervalMs: number): void {
  const tick = () => {
    if (lifecycleJobRunning) return;
    lifecycleJobRunning = true;
    expireStaleMembershipRequests()
      .catch((err) => {
        lifecycleLogger.error(
          { err },
          "Membership request lifecycle job tick failed",
        );
      })
      .finally(() => {
        lifecycleJobRunning = false;
      });
  };
  tick();
  setInterval(tick, intervalMs).unref?.();
}
