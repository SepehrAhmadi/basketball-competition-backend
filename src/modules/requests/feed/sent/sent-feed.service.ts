import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import { jalaliDateToTehranBoundary } from "../../../../utils/date.util.ts";
import membershipRequestsService from "../../membership/membership-requests.service.ts";
import leagueRegistrationRequestsService from "../../league-registration/league-registration-requests.service.ts";
import { expireStaleLeagueRegistrationRequests } from "../../league-registration/lib/league-registration-request.lifecycle.ts";
import {
  leagueRegistrationRequestInclude,
  loadTeamEligibilitySnapshots,
  toUserLeagueRegistrationRequestItem,
} from "../../league-registration/lib/league-registration-request.mapper.ts";
import {
  buildLeagueRegistrationPrismaWhere,
  queryCombinedSentPage,
  type ResolvedSentFilters,
} from "./lib/sent-feed.query.ts";

export interface SentFeedQueryInput {
  page: number;
  pageSize: number;
  scope: "ALL" | "MINE";
  type?: "ALL" | "TEAM_INVITE" | "LEAGUE_REGISTRATION";
  organizationId?: number;
  teamId?: number;
  seasonId?: number;
  role?: "COACH" | "PLAYER";
  status?: "PENDING" | "ACCEPTED" | "APPROVED" | "REJECTED" | "CANCELED" | "EXPIRED";
  fromDate?: string;
  toDate?: string;
}

async function listSentFeed(input: SentFeedQueryInput, actor: Actor) {
  const fromDate = input.fromDate
    ? jalaliDateToTehranBoundary(input.fromDate, "start")
    : undefined;
  const toDate = input.toDate
    ? jalaliDateToTehranBoundary(input.toDate, "end")
    : undefined;

  // Backward compatibility: callers passing `role` without `type` (e.g. team roster pending invites)
  // expect TEAM_INVITE results only.
  const effectiveType =
    input.type ?? (input.role !== undefined ? "TEAM_INVITE" : "ALL");

  if (effectiveType === "TEAM_INVITE") {
    return membershipRequestsService.listSentRequests(
      {
        page: input.page,
        pageSize: input.pageSize,
        scope: input.scope,
        organizationId: input.organizationId,
        teamId: input.teamId,
        role: input.role,
        status: input.status,
        fromDate,
        toDate,
      },
      actor,
    );
  }

  const filters: ResolvedSentFilters = {
    scope: input.scope,
    organizationId: input.organizationId,
    teamId: input.teamId,
    seasonId: input.seasonId,
    role: input.role,
    status: input.status,
    fromDate,
    toDate,
  };

  if (effectiveType === "LEAGUE_REGISTRATION") {
    if (
      input.scope === "ALL" &&
      input.organizationId !== undefined &&
      !actor.isAdmin &&
      !actor.managedOrgIds.has(input.organizationId)
    ) {
      throw new AppError(
        403,
        messages.error.leagueRegistrationRequest.notAuthorized,
      );
    }

    if (actor.isAdmin) {
      await expireStaleLeagueRegistrationRequests(new Date());
    } else if (actor.managedOrgIds.size > 0) {
      await expireStaleLeagueRegistrationRequests(new Date(), {
        organizationId: { in: [...actor.managedOrgIds] },
      });
    } else if (actor.userId !== null) {
      await expireStaleLeagueRegistrationRequests(new Date(), {
        requestedByUserId: actor.userId,
      });
    }
    const where = await buildLeagueRegistrationPrismaWhere(filters, actor);
    if (!where) {
      return {
        items: [],
        total: 0,
        page: input.page,
        pageSize: input.pageSize,
      };
    }

    const [rows, total] = await prisma.$transaction([
      prisma.leagueRegistrationRequest.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        include: leagueRegistrationRequestInclude,
      }),
      prisma.leagueRegistrationRequest.count({ where }),
    ]);
    const snapshots = await loadTeamEligibilitySnapshots(rows);

    return {
      items: rows.map((row) =>
        toUserLeagueRegistrationRequestItem(row, actor, snapshots.get(row.id)),
      ),
      total,
      page: input.page,
      pageSize: input.pageSize,
    };
  }

  const { refs, total } = await queryCombinedSentPage(
    filters,
    actor,
    input.page,
    input.pageSize,
  );
  if (refs.length === 0) {
    return {
      items: [],
      total,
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
    membershipRequestsService.hydrateSentByIds(inviteIds, actor),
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
    page: input.page,
    pageSize: input.pageSize,
  };
}

export default {
  listSentFeed,
};
