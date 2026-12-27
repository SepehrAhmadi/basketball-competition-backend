import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";
import membershipRequestsService from "../../membership/membership-requests.service.ts";
import leagueRegistrationRequestsService from "../../league-registration/league-registration-requests.service.ts";
import { expireStaleMembershipRequests } from "../../membership/lib/membership-request.lifecycle.ts";
import { expireStaleLeagueRegistrationRequests } from "../../league-registration/lib/league-registration-request.lifecycle.ts";
import {
  leagueRegistrationRequestInclude,
  loadTeamEligibilitySnapshots,
  toUserLeagueRegistrationRequestItem,
} from "../../league-registration/lib/league-registration-request.mapper.ts";
import { mapStatusForLeagueRegistration } from "../sent/lib/sent-feed.query.ts";
import { queryCombinedIncomingPage } from "./lib/incoming-feed.query.ts";

export interface IncomingFeedQueryInput {
  page: number;
  pageSize: number;
  type?: "ALL" | "TEAM_INVITE" | "LEAGUE_REGISTRATION";
  organizationId?: number;
  status?:
    | "PENDING"
    | "ACCEPTED"
    | "APPROVED"
    | "REJECTED"
    | "CANCELED"
    | "EXPIRED";
}

async function countPending(
  actor: Actor,
  options?: { organizationId?: number; now?: Date },
) {
  const userId = actor.userId!;
  const now = options?.now ?? new Date();
  const todayStart = tehranDayStart(now);
  const managedOrgIds = [...actor.managedOrgIds];

  const scopedOrgIds =
    options?.organizationId !== undefined
      ? actor.managedOrgIds.has(options.organizationId)
        ? [options.organizationId]
        : []
      : managedOrgIds;

  const [teamInvitePendingCount, leagueInvitePendingCount] = await Promise.all([
    prisma.membershipRequest.count({
      where: {
        targetUserId: userId,
        status: "PENDING",
        ...(options?.organizationId !== undefined
          ? { organizationId: options.organizationId }
          : {}),
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    scopedOrgIds.length === 0
      ? Promise.resolve(0)
      : prisma.leagueRegistrationRequest.count({
          where: {
            direction: "ORGANIZER_INVITE",
            status: "PENDING",
            organizationId: { in: scopedOrgIds },
            team: { status: "ACTIVE" },
            organization: { status: "ACTIVE" },
            leagueEdition: {
              status: "REGISTRATION",
              OR: [
                { rosterDeadline: null },
                { rosterDeadline: { gte: todayStart } },
              ],
            },
          },
        }),
  ]);

  return {
    teamInvitePendingCount,
    leagueInvitePendingCount,
    incomingPendingCount: teamInvitePendingCount + leagueInvitePendingCount,
  };
}

async function listIncomingFeed(input: IncomingFeedQueryInput, actor: Actor) {
  const userId = actor.userId;
  if (userId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const now = new Date();
  const managedOrgIds = [...actor.managedOrgIds];
  await Promise.all([
    expireStaleMembershipRequests(now, { targetUserId: userId }),
    managedOrgIds.length > 0
      ? expireStaleLeagueRegistrationRequests(now, {
          direction: "ORGANIZER_INVITE",
          organizationId: { in: managedOrgIds },
        })
      : Promise.resolve(0),
  ]);

  const effectiveType = input.type ?? "ALL";

  if (effectiveType === "TEAM_INVITE") {
    const mappedStatus =
      input.status === "APPROVED" ? "ACCEPTED" : input.status;
    return membershipRequestsService.listIncomingRequests(
      {
        page: input.page,
        pageSize: input.pageSize,
        status: mappedStatus,
      },
      actor,
    );
  }

  if (effectiveType === "LEAGUE_REGISTRATION") {
    if (
      input.organizationId !== undefined &&
      !actor.managedOrgIds.has(input.organizationId)
    ) {
      throw new AppError(
        403,
        messages.error.leagueRegistrationRequest.notAuthorized,
      );
    }

    const scopedOrgIds =
      input.organizationId !== undefined
        ? [input.organizationId]
        : managedOrgIds;

    if (scopedOrgIds.length === 0) {
      return {
        items: [],
        total: 0,
        pendingCount: 0,
        page: input.page,
        pageSize: input.pageSize,
      };
    }

    const mappedStatus = mapStatusForLeagueRegistration(input.status);
    const where: Prisma.LeagueRegistrationRequestWhereInput = {
      direction: "ORGANIZER_INVITE",
      organizationId: { in: scopedOrgIds },
      team: { status: { not: "DELETED" } },
      ...(mappedStatus ? { status: mappedStatus } : {}),
    };

    const orderBy: Prisma.LeagueRegistrationRequestOrderByWithRelationInput[] =
      input.status
        ? [{ createdAt: "desc" }, { id: "desc" }]
        : [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }];

    const [rows, total, counts] = await Promise.all([
      prisma.leagueRegistrationRequest.findMany({
        where,
        orderBy,
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        include: leagueRegistrationRequestInclude,
      }),
      prisma.leagueRegistrationRequest.count({ where }),
      countPending(actor, { organizationId: input.organizationId, now }),
    ]);

    const snapshots = await loadTeamEligibilitySnapshots(rows);
    return {
      items: rows.map((row) =>
        toUserLeagueRegistrationRequestItem(row, actor, snapshots.get(row.id)),
      ),
      total,
      pendingCount: counts.leagueInvitePendingCount,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  const [{ refs, total }, counts] = await Promise.all([
    queryCombinedIncomingPage(
      {
        organizationId: input.organizationId,
        status: input.status,
      },
      actor,
      input.page,
      input.pageSize,
    ),
    countPending(actor, { organizationId: input.organizationId, now }),
  ]);

  if (refs.length === 0) {
    return {
      items: [],
      total,
      pendingCount: counts.incomingPendingCount,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  const inviteIds = refs
    .filter((r) => r.itemType === "TEAM_INVITE")
    .map((r) => r.id);
  const leagueRegIds = refs
    .filter((r) => r.itemType === "LEAGUE_REGISTRATION")
    .map((r) => r.id);

  const [inviteMap, leagueRegMap] = await Promise.all([
    membershipRequestsService.hydrateIncomingByIds(inviteIds, actor),
    leagueRegistrationRequestsService.hydrateByIds(leagueRegIds, actor),
  ]);

  const items = refs
    .map((ref) =>
      ref.itemType === "TEAM_INVITE"
        ? inviteMap.get(ref.id)
        : leagueRegMap.get(ref.id),
    )
    .filter((item): item is NonNullable<typeof item> => item !== undefined);

  return {
    items,
    total,
    pendingCount: counts.incomingPendingCount,
    page: input.page,
    pageSize: input.pageSize,
  };
}

async function getSummary(actor: Actor) {
  if (actor.userId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }
  return countPending(actor);
}

export default {
  listIncomingFeed,
  getSummary,
};
