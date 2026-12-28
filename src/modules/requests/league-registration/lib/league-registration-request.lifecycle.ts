import prisma from "../../../../config/db.config.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";
import { notifyUserEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import { getOrganizationManagerUserIds } from "../../../notifications/lib/notification.recipients.ts";

export function buildStalePendingRegistrationWhere(
  now: Date = new Date(),
  extraWhere?: Prisma.LeagueRegistrationRequestWhereInput,
): Prisma.LeagueRegistrationRequestWhereInput {
  const todayStart = tehranDayStart(now);
  const staleCondition: Prisma.LeagueRegistrationRequestWhereInput = {
    status: "PENDING",
    OR: [
      { leagueEdition: { status: { not: "REGISTRATION" } } },
      { leagueEdition: { rosterDeadline: { lt: todayStart } } },
      { team: { status: { not: "ACTIVE" } } },
      { organization: { status: { not: "ACTIVE" } } },
    ],
  };
  return extraWhere ? { AND: [staleCondition, extraWhere] } : staleCondition;
}

export async function expireStaleLeagueRegistrationRequests(
  now: Date = new Date(),
  extraWhere?: Prisma.LeagueRegistrationRequestWhereInput,
): Promise<number> {
  const candidates = await prisma.leagueRegistrationRequest.findMany({
    where: buildStalePendingRegistrationWhere(now, extraWhere),
    select: {
      id: true,
      direction: true,
      leagueEditionId: true,
      organizationId: true,
      team: { select: { name: true } },
      leagueEdition: {
        select: { series: { select: { name: true } } },
      },
    },
  });
  if (candidates.length === 0) return 0;

  const orgIds = [...new Set(candidates.map((c) => c.organizationId))];
  const managers = await prisma.organizationManager.findMany({
    where: {
      organizationId: { in: orgIds },
      user: { status: "ACTIVE" },
    },
    select: { organizationId: true, userId: true },
  });
  const managersByOrg = new Map<number, number[]>();
  for (const m of managers) {
    const list = managersByOrg.get(m.organizationId) ?? [];
    list.push(m.userId);
    managersByOrg.set(m.organizationId, list);
  }

  let expiredCount = 0;
  for (const c of candidates) {
    const claimed = await prisma.leagueRegistrationRequest.updateMany({
      where: { id: c.id, status: "PENDING" },
      data: { status: "EXPIRED", pendingKey: null },
    });
    if (claimed.count !== 1) continue;
    expiredCount += 1;

    const recipientUserIds =
      managersByOrg.get(c.organizationId) ??
      (await getOrganizationManagerUserIds([c.organizationId]));
    const eventName =
      c.direction === "ORGANIZER_INVITE"
        ? "league_invite.expired"
        : "league_registration.expired";
    await notifyUserEvent(eventName, {
      recipientUserIds,
      actorUserId: null,
      entityId: c.id,
      metadata: {
        requestId: c.id,
        editionId: c.leagueEditionId,
        direction: c.direction,
        ...(c.direction === "ORGANIZER_INVITE"
          ? { route: "/profile?tab=requests" }
          : {}),
      },
      params: {
        teamName: c.team.name,
        leagueName: c.leagueEdition.series.name,
      },
    });
  }

  return expiredCount;
}
