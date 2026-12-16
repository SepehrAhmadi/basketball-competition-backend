import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { tehranDayStart } from "../../../utils/date.util.ts";
import { isSeasonEditable } from "../../seasons/lib/season.rules.ts";
import { upsertTeamSeasonMember } from "../../teams/lib/team-roster.writes.ts";
import { notifyUserEvent } from "../../notifications/lib/notification.dispatcher.ts";
import { getOrganizationManagerUserIds } from "../../notifications/lib/notification.recipients.ts";
import {
  canCancelRequest,
  evaluateCreateInvite,
  resolveTeamRequestsVisibility,
} from "./membership-requests.policy.ts";
import {
  buildPendingKey,
  computeExpiresAt,
  isRequestExpired,
} from "./lib/membership-request.rules.ts";
import { expireStaleMembershipRequests } from "./lib/membership-request.lifecycle.ts";
import {
  loadOtherSeasonTeamsForRequests,
  membershipRequestInclude,
  resolveRequesterRoles,
  toMembershipRequestItem,
  type MembershipRequestRow,
} from "./lib/membership-request.mapper.ts";

export interface CreateMembershipRequestInput {
  teamId: number;
  seasonId: number;
  userId: number;
  role: "COACH" | "PLAYER";
  jerseyNumber?: number;
  isHeadCoach?: boolean;
  note?: string;
}

export interface IncomingRequestsQuery {
  page: number;
  pageSize: number;
  status?: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELED" | "EXPIRED";
}

export interface SentRequestsQuery {
  page: number;
  pageSize: number;
  scope: "ALL" | "MINE";
  organizationId?: number;
  teamId?: number;
  seasonId?: number;
  role?: "COACH" | "PLAYER";
  status?: "PENDING" | "ACCEPTED" | "APPROVED" | "REJECTED" | "CANCELED" | "EXPIRED";
  fromDate?: Date;
  toDate?: Date;
}

async function mapRequestRows(
  rows: MembershipRequestRow[],
  actor: Actor,
  options: { includeOtherSeasonTeams?: boolean; now?: Date } = {},
) {
  const [requesterRoles, otherTeamsMap] = await Promise.all([
    resolveRequesterRoles(rows),
    options.includeOtherSeasonTeams
      ? loadOtherSeasonTeamsForRequests(rows)
      : Promise.resolve(new Map()),
  ]);

  return rows.map((row) =>
    toMembershipRequestItem(row, {
      actor,
      requesterRole: requesterRoles.get(row.id) ?? null,
      otherSeasonTeams: otherTeamsMap.get(row.id) ?? [],
      now: options.now,
    }),
  );
}

async function createRequest(data: CreateMembershipRequestInput, actor: Actor) {
  const actorUserId = actor.userId;
  if (actorUserId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const team = await prisma.team.findFirst({
    where: { id: data.teamId, status: { not: "DELETED" } },
    select: { id: true, name: true, organizationId: true },
  });
  if (!team) {
    throw new AppError(404, messages.error.team.notFound);
  }

  const isHeadCoach = data.role === "COACH" ? (data.isHeadCoach ?? false) : false;
  if (isHeadCoach && data.role !== "COACH") {
    throw new AppError(400, messages.error.team.headCoachRequiredRole);
  }

  const inviteEval = evaluateCreateInvite(actor, {
    organizationId: team.organizationId,
    teamId: data.teamId,
    seasonId: data.seasonId,
    role: data.role,
    isHeadCoach,
    seasonEditable: true,
  });
  if (!inviteEval.allowed) {
    if (inviteEval.reason === "COACH_ONLY_PLAYER") {
      throw new AppError(403, messages.error.team.coachOnlyManagesPlayer);
    }
    if (inviteEval.reason === "HEAD_COACH_FORBIDDEN") {
      throw new AppError(403, messages.error.team.headCoachAssignForbidden);
    }
    throw new AppError(403, messages.error.team.notAuthorized);
  }

  const [season, targetUser, hasUserRole] = await Promise.all([
    prisma.season.findFirst({ where: { id: data.seasonId } }),
    prisma.user.findFirst({ where: { id: data.userId, status: "ACTIVE" } }),
    prisma.userRole.findFirst({
      where: { userId: data.userId, role: data.role },
    }),
  ]);
  if (!season) throw new AppError(404, messages.error.team.seasonNotFound);
  if (!actor.isAdmin && !isSeasonEditable(season)) {
    throw new AppError(409, messages.error.team.seasonClosed);
  }
  if (!targetUser) throw new AppError(404, messages.error.team.userNotFound);
  if (!hasUserRole) throw new AppError(400, messages.error.team.userMissingRole);

  const jerseyNumber =
    data.role === "PLAYER" ? (data.jerseyNumber ?? null) : null;

  const existingActiveMember = await prisma.teamSeasonMember.findFirst({
    where: {
      teamId: data.teamId,
      seasonId: data.seasonId,
      userId: data.userId,
      role: data.role,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (existingActiveMember) {
    throw new AppError(409, messages.error.team.memberAlreadyExists);
  }

  if (jerseyNumber !== null) {
    const jerseyHolder = await prisma.teamSeasonMember.findFirst({
      where: {
        teamId: data.teamId,
        seasonId: data.seasonId,
        jerseyNumber,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (jerseyHolder) {
      throw new AppError(409, messages.error.team.jerseyConflict);
    }
  }

  // Self-add shortcut: an organization manager adding themselves joins directly.
  if (actor.managedOrgIds.has(team.organizationId) && data.userId === actorUserId) {
    try {
      const member = await prisma.$transaction(async (tx) => {
        const result = await upsertTeamSeasonMember(tx, {
          teamId: data.teamId,
          seasonId: data.seasonId,
          userId: data.userId,
          organizationId: team.organizationId,
          role: data.role,
          jerseyNumber,
          isHeadCoach,
        });
        return result.member;
      });
      return { mode: "DIRECT" as const, member };
    } catch (err: any) {
      if (err?.code === "P2002") {
        const duplicate = await prisma.teamSeasonMember.findFirst({
          where: {
            teamId: data.teamId,
            seasonId: data.seasonId,
            userId: data.userId,
            role: data.role,
            status: "ACTIVE",
          },
        });
        throw new AppError(
          409,
          duplicate
            ? messages.error.team.memberAlreadyExists
            : messages.error.team.jerseyConflict,
        );
      }
      throw err;
    }
  }

  const now = new Date();
  await expireStaleMembershipRequests(now, {
    teamId: data.teamId,
    seasonId: data.seasonId,
  });

  if (isHeadCoach) {
    const headCoachPending = await prisma.membershipRequest.findFirst({
      where: {
        teamId: data.teamId,
        seasonId: data.seasonId,
        role: "COACH",
        isHeadCoach: true,
        status: "PENDING",
      },
      select: { id: true },
    });
    if (headCoachPending) {
      throw new AppError(
        409,
        messages.error.membershipRequest.headCoachPendingExists,
      );
    }
  }

  const pendingKey = buildPendingKey(
    "TEAM_INVITE",
    data.teamId,
    data.seasonId,
    data.userId,
    data.role,
  );

  let created: MembershipRequestRow;
  try {
    created = (await prisma.membershipRequest.create({
      data: {
        kind: "TEAM_INVITE",
        status: "PENDING",
        organizationId: team.organizationId,
        teamId: data.teamId,
        seasonId: data.seasonId,
        targetUserId: data.userId,
        requestedByUserId: actorUserId,
        role: data.role,
        jerseyNumber,
        isHeadCoach,
        note: data.note?.trim() ? data.note.trim() : null,
        expiresAt: computeExpiresAt(now),
        pendingKey,
      },
      include: membershipRequestInclude,
    })) as MembershipRequestRow;
  } catch (err: any) {
    if (err?.code === "P2002") {
      throw new AppError(409, messages.error.membershipRequest.duplicatePending);
    }
    throw err;
  }

  await notifyUserEvent("team_request.received", {
    recipientUserIds: [data.userId],
    actorUserId,
    entityId: created.id,
    metadata: {
      requestId: created.id,
      teamId: data.teamId,
      seasonId: data.seasonId,
      organizationId: team.organizationId,
      role: data.role,
      isHeadCoach,
      route: "/profile?tab=requests",
    },
    params: {
      teamName: team.name,
      role: data.role,
      isHeadCoach,
    },
  });

  const [mapped] = await mapRequestRows([created], actor, {
    includeOtherSeasonTeams: true,
    now,
  });

  return { mode: "REQUEST" as const, request: mapped };
}

async function listIncomingRequests(query: IncomingRequestsQuery, actor: Actor) {
  const userId = actor.userId;
  if (userId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const now = new Date();
  await expireStaleMembershipRequests(now, { targetUserId: userId });

  const baseWhere: Prisma.MembershipRequestWhereInput = { targetUserId: userId };
  const where: Prisma.MembershipRequestWhereInput = query.status
    ? { ...baseWhere, status: query.status }
    : baseWhere;

  const orderBy: Prisma.MembershipRequestOrderByWithRelationInput[] = query.status
    ? [{ createdAt: "desc" }, { id: "desc" }]
    : [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }];

  const [rows, total, pendingCount] = await prisma.$transaction([
    prisma.membershipRequest.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: membershipRequestInclude,
    }),
    prisma.membershipRequest.count({ where }),
    prisma.membershipRequest.count({
      where: { ...baseWhere, status: "PENDING" },
    }),
  ]);

  const items = await mapRequestRows(rows as MembershipRequestRow[], actor, {
    includeOtherSeasonTeams: true,
    now,
  });

  return {
    items,
    total,
    pendingCount,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function listSentRequests(query: SentRequestsQuery, actor: Actor) {
  const userId = actor.userId;
  if (userId === null && !actor.isAdmin) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const now = new Date();
  const where: Prisma.MembershipRequestWhereInput = {};
  let forcedRole: "COACH" | "PLAYER" | undefined = query.role;

  if (query.scope === "MINE") {
    where.requestedByUserId = userId!;
    if (query.organizationId !== undefined) {
      where.organizationId = query.organizationId;
    }
    if (query.teamId !== undefined) {
      where.teamId = query.teamId;
    }
  } else {
    if (query.teamId !== undefined) {
      const team = await prisma.team.findFirst({
        where: { id: query.teamId, status: { not: "DELETED" } },
        select: { id: true, organizationId: true },
      });
      if (!team) {
        throw new AppError(404, messages.error.team.notFound);
      }

      if (
        query.organizationId !== undefined &&
        team.organizationId !== query.organizationId
      ) {
        return {
          items: [],
          total: 0,
          page: query.page,
          pageSize: query.pageSize,
        };
      }

      if (query.seasonId !== undefined) {
        const visibility = resolveTeamRequestsVisibility(actor, {
          organizationId: team.organizationId,
          teamId: team.id,
          seasonId: query.seasonId,
          role: query.role,
        });
        if (!visibility.allowed) {
          throw new AppError(
            403,
            messages.error.membershipRequest.notAuthorized,
          );
        }
        if (visibility.forcedRole) {
          forcedRole = visibility.forcedRole;
        }
        where.teamId = team.id;
      } else {
        where.teamId = team.id;
        if (!actor.isAdmin && !actor.managedOrgIds.has(team.organizationId)) {
          where.requestedByUserId = userId!;
        }
      }
    } else if (query.organizationId !== undefined) {
      if (!actor.isAdmin && !actor.managedOrgIds.has(query.organizationId)) {
        throw new AppError(403, messages.error.membershipRequest.notAuthorized);
      }
      where.organizationId = query.organizationId;
    } else if (!actor.isAdmin) {
      const managedOrgIds = [...actor.managedOrgIds];
      if (managedOrgIds.length > 0) {
        where.OR = [
          { requestedByUserId: userId! },
          { organizationId: { in: managedOrgIds } },
        ];
      } else {
        where.requestedByUserId = userId!;
      }
    }
  }

  if (query.seasonId !== undefined) where.seasonId = query.seasonId;
  if (forcedRole !== undefined) where.role = forcedRole;
  if (query.fromDate || query.toDate) {
    where.createdAt = {
      ...(query.fromDate ? { gte: query.fromDate } : {}),
      ...(query.toDate ? { lte: query.toDate } : {}),
    };
  }

  await expireStaleMembershipRequests(now, where);

  if (query.status !== undefined) {
    where.status = query.status === "APPROVED" ? "ACCEPTED" : query.status;
  }

  const [rows, total] = await prisma.$transaction([
    prisma.membershipRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: membershipRequestInclude,
    }),
    prisma.membershipRequest.count({ where }),
  ]);

  const items = await mapRequestRows(rows as MembershipRequestRow[], actor, {
    includeOtherSeasonTeams: false,
    now,
  });

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getSummary(actor: Actor) {
  const userId = actor.userId;
  if (userId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const now = new Date();
  const todayStart = tehranDayStart(now);
  const incomingPendingCount = await prisma.membershipRequest.count({
    where: {
      targetUserId: userId,
      status: "PENDING",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      season: {
        isActive: true,
        endDate: { gte: todayStart },
      },
    },
  });

  return { incomingPendingCount };
}

async function acceptRequest(requestId: number, actor: Actor) {
  const actorUserId = actor.userId;
  if (actorUserId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const row = await prisma.membershipRequest.findUnique({
    where: { id: requestId },
    include: {
      team: { select: { id: true, name: true, status: true, organizationId: true } },
      season: { select: { id: true, name: true, isActive: true, endDate: true } },
      targetUser: { select: { id: true, fullName: true, status: true } },
    },
  });
  if (!row) {
    throw new AppError(404, messages.error.membershipRequest.notFound);
  }
  if (row.targetUserId !== actorUserId) {
    throw new AppError(
      403,
      messages.error.membershipRequest.cannotRespondOwnRequest,
    );
  }
  if (row.status !== "PENDING") {
    throw new AppError(409, messages.error.membershipRequest.notPending);
  }

  const now = new Date();
  if (row.team.status === "DELETED") {
    await prisma.membershipRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "EXPIRED", pendingKey: null },
    });
    throw new AppError(409, messages.error.membershipRequest.teamNotActive);
  }
  if (isRequestExpired(row, row.season, now)) {
    await prisma.membershipRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "EXPIRED", pendingKey: null },
    });
    throw new AppError(409, messages.error.membershipRequest.expired);
  }

  if (row.targetUser.status !== "ACTIVE") {
    throw new AppError(404, messages.error.team.userNotFound);
  }
  const hasUserRole = await prisma.userRole.findFirst({
    where: { userId: row.targetUserId, role: row.role },
    select: { id: true },
  });
  if (!hasUserRole) {
    throw new AppError(400, messages.error.team.userMissingRole);
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const claimed = await tx.membershipRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: {
        status: "ACCEPTED",
        pendingKey: null,
        respondedByUserId: actorUserId,
        respondedAt: now,
      },
    });
    if (claimed.count === 0) {
      throw new AppError(409, messages.error.membershipRequest.notPending);
    }

    const existingActiveMember = await tx.teamSeasonMember.findFirst({
      where: {
        teamId: row.teamId,
        seasonId: row.seasonId,
        userId: row.targetUserId,
        role: row.role,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (existingActiveMember) {
      throw new AppError(409, messages.error.team.memberAlreadyExists);
    }

    const { member, jerseyCleared } = await upsertTeamSeasonMember(tx, {
      teamId: row.teamId,
      seasonId: row.seasonId,
      userId: row.targetUserId,
      organizationId: row.organizationId,
      role: row.role,
      jerseyNumber: row.jerseyNumber,
      isHeadCoach: row.isHeadCoach,
      fallbackNullJerseyOnConflict: true,
    });

    const updated = await tx.membershipRequest.update({
      where: { id: requestId },
      data: { resultingMemberId: member.id },
      include: membershipRequestInclude,
    });

    return {
      updated: updated as MembershipRequestRow,
      member,
      jerseyCleared,
    };
  });

  const managerIds = await getOrganizationManagerUserIds([row.organizationId]);
  const recipients = [...new Set([row.requestedByUserId, ...managerIds])].filter(
    (id) => id !== actorUserId,
  );
  if (recipients.length > 0) {
    await notifyUserEvent("team_request.accepted", {
      recipientUserIds: recipients,
      actorUserId,
      entityId: row.id,
      metadata: {
        requestId: row.id,
        teamId: row.teamId,
        seasonId: row.seasonId,
        organizationId: row.organizationId,
        role: row.role,
        isHeadCoach: row.isHeadCoach,
        jerseyCleared: txResult.jerseyCleared,
        route: "/profile?tab=requests",
      },
      params: {
        userName: row.targetUser.fullName,
        teamName: row.team.name,
        role: row.role,
        isHeadCoach: row.isHeadCoach,
        jerseyCleared: txResult.jerseyCleared,
      },
    });
  }

  const [mapped] = await mapRequestRows([txResult.updated], actor, {
    includeOtherSeasonTeams: false,
    now,
  });

  return {
    request: mapped,
    member: txResult.member,
    jerseyCleared: txResult.jerseyCleared,
  };
}

async function rejectRequest(
  requestId: number,
  data: { responseNote?: string },
  actor: Actor,
) {
  const actorUserId = actor.userId;
  if (actorUserId === null) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const row = await prisma.membershipRequest.findUnique({
    where: { id: requestId },
    include: {
      team: { select: { id: true, name: true } },
      season: { select: { id: true, isActive: true, endDate: true } },
      targetUser: { select: { id: true, fullName: true } },
    },
  });
  if (!row) {
    throw new AppError(404, messages.error.membershipRequest.notFound);
  }
  if (row.targetUserId !== actorUserId) {
    throw new AppError(
      403,
      messages.error.membershipRequest.cannotRespondOwnRequest,
    );
  }
  if (row.status !== "PENDING") {
    throw new AppError(409, messages.error.membershipRequest.notPending);
  }

  const now = new Date();
  if (isRequestExpired(row, row.season, now)) {
    await prisma.membershipRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "EXPIRED", pendingKey: null },
    });
    throw new AppError(409, messages.error.membershipRequest.expired);
  }

  const result = await prisma.membershipRequest.updateMany({
    where: { id: requestId, status: "PENDING" },
    data: {
      status: "REJECTED",
      pendingKey: null,
      respondedByUserId: actorUserId,
      respondedAt: now,
      responseNote: data.responseNote?.trim() ? data.responseNote.trim() : null,
    },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.membershipRequest.notPending);
  }

  if (row.requestedByUserId !== actorUserId) {
    await notifyUserEvent("team_request.rejected", {
      recipientUserIds: [row.requestedByUserId],
      actorUserId,
      entityId: row.id,
      metadata: {
        requestId: row.id,
        teamId: row.teamId,
        seasonId: row.seasonId,
        organizationId: row.organizationId,
        role: row.role,
        isHeadCoach: row.isHeadCoach,
        route: "/profile?tab=requests",
      },
      params: {
        userName: row.targetUser.fullName,
        teamName: row.team.name,
        role: row.role,
        isHeadCoach: row.isHeadCoach,
      },
    });
  }

  const updated = (await prisma.membershipRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: membershipRequestInclude,
  })) as MembershipRequestRow;

  const [mapped] = await mapRequestRows([updated], actor, {
    includeOtherSeasonTeams: false,
    now,
  });
  return mapped;
}

async function cancelRequest(requestId: number, actor: Actor) {
  const actorUserId = actor.userId;
  if (actorUserId === null && !actor.isAdmin) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const row = await prisma.membershipRequest.findUnique({
    where: { id: requestId },
    include: {
      team: { select: { id: true, name: true } },
      season: { select: { id: true, isActive: true, endDate: true } },
    },
  });
  if (!row) {
    throw new AppError(404, messages.error.membershipRequest.notFound);
  }
  if (row.status !== "PENDING") {
    throw new AppError(409, messages.error.membershipRequest.notPending);
  }

  const now = new Date();
  if (isRequestExpired(row, row.season, now)) {
    await prisma.membershipRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "EXPIRED", pendingKey: null },
    });
    throw new AppError(409, messages.error.membershipRequest.expired);
  }

  if (!canCancelRequest(actor, row, row.season, now)) {
    throw new AppError(403, messages.error.membershipRequest.notAuthorized);
  }

  const result = await prisma.membershipRequest.updateMany({
    where: { id: requestId, status: "PENDING" },
    data: {
      status: "CANCELED",
      pendingKey: null,
      respondedByUserId: actorUserId,
      respondedAt: now,
    },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.membershipRequest.notPending);
  }

  await notifyUserEvent("team_request.canceled", {
    recipientUserIds: [row.targetUserId],
    actorUserId,
    entityId: row.id,
    metadata: {
      requestId: row.id,
      teamId: row.teamId,
      seasonId: row.seasonId,
      organizationId: row.organizationId,
      role: row.role,
      isHeadCoach: row.isHeadCoach,
      route: "/profile?tab=requests",
    },
    params: {
      teamName: row.team.name,
      role: row.role,
      isHeadCoach: row.isHeadCoach,
    },
  });

  const updated = (await prisma.membershipRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: membershipRequestInclude,
  })) as MembershipRequestRow;

  const [mapped] = await mapRequestRows([updated], actor, {
    includeOtherSeasonTeams: false,
    now,
  });
  return mapped;
}

async function hydrateSentByIds(ids: number[], actor: Actor) {
  if (ids.length === 0) return new Map<number, ReturnType<typeof toMembershipRequestItem>>();
  const rows = await prisma.membershipRequest.findMany({
    where: { id: { in: ids } },
    include: membershipRequestInclude,
  });
  const mapped = await mapRequestRows(rows as MembershipRequestRow[], actor, {
    includeOtherSeasonTeams: false,
  });
  return new Map(mapped.map((item) => [item.id, item]));
}

export default {
  createRequest,
  listIncomingRequests,
  listSentRequests,
  hydrateSentByIds,
  getSummary,
  acceptRequest,
  rejectRequest,
  cancelRequest,
};
