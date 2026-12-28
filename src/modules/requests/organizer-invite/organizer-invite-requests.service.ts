import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type { OrganizerMemberInviteStatus } from "../../../prisma/generated/prisma/enums.ts";
import AppError from "../../../utils/appError.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { messages } from "../../../language/message.ts";
import type { OrganizerContext } from "../../../authz/organizer-context.ts";
import { hasPrivilegeEscalation } from "../../organizers/lib/organizer-rbac.rules.ts";
import {
  loadScopedRolesOrFail,
  toOrganizerMemberItem,
} from "../../organizers/members/organizer-members.service.ts";
import {
  buildOrganizerInvitePendingKey,
  computeOrganizerInviteExpiresAt,
  isOrganizerInviteExpired,
  remainingOrganizerInviteDays,
} from "./lib/organizer-invite-request.rules.ts";
import {
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";

const baseUrl = process.env.BASE_URL;

export interface CreateOrganizerInviteInput {
  phone: string;
  roleIds: number[];
  note?: string;
}

export interface ListOrganizerInvitesQuery {
  page: number;
  pageSize: number;
  status?: OrganizerMemberInviteStatus;
  search?: string;
}

export interface ListIncomingOrganizerInvitesQuery {
  page: number;
  pageSize: number;
  status?: OrganizerMemberInviteStatus;
}

export const organizerInviteInclude = {
  organizer: {
    select: {
      id: true,
      name: true,
      slug: true,
      organizerType: true,
      verificationBadge: true,
      logoUrl: true,
      status: true,
    },
  },
  targetUser: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      avatarUrl: true,
      status: true,
    },
  },
  invitedBy: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
    },
  },
  roles: {
    orderBy: { id: "asc" as const },
    select: {
      id: true,
      organizerRoleId: true,
      roleNameSnapshot: true,
      organizerRole: {
        select: {
          id: true,
          name: true,
          permissions: { select: { permission: true } },
        },
      },
    },
  },
} as const;

export type OrganizerInviteRow = Prisma.OrganizerMemberInviteGetPayload<{
  include: typeof organizerInviteInclude;
}>;

export async function expireStaleOrganizerInvites(
  now: Date = new Date(),
  scope?: {
    organizerId?: number;
    targetUserId?: number;
  },
): Promise<number> {
  const candidates = await prisma.organizerMemberInvite.findMany({
    where: {
      status: "PENDING",
      expiresAt: { lte: now },
      ...(scope?.organizerId !== undefined
        ? { organizerId: scope.organizerId }
        : {}),
      ...(scope?.targetUserId !== undefined
        ? { targetUserId: scope.targetUserId }
        : {}),
    },
    select: {
      id: true,
      organizerId: true,
      targetUserId: true,
      organizer: { select: { name: true, status: true } },
      targetUser: { select: { fullName: true, status: true } },
    },
  });
  if (candidates.length === 0) return 0;

  let expiredCount = 0;
  for (const candidate of candidates) {
    const claimed = await prisma.organizerMemberInvite.updateMany({
      where: { id: candidate.id, status: "PENDING" },
      data: {
        status: "EXPIRED",
        pendingKey: null,
      },
    });
    if (claimed.count === 0) continue;
    expiredCount += 1;

    if (candidate.organizer.status !== "ACTIVE") {
      continue;
    }

    await Promise.all([
      ...(candidate.targetUser.status === "ACTIVE"
        ? [
            notifyUserEvent("organizer_invite.expired", {
              recipientUserIds: [candidate.targetUserId],
              actorUserId: null,
              entityId: candidate.id,
              metadata: {
                inviteId: candidate.id,
                organizerId: candidate.organizerId,
                route: "/profile?tab=requests",
              },
              params: {
                organizerName: candidate.organizer.name,
              },
            }),
          ]
        : []),
      notifyOrganizerEvent(candidate.organizerId, "organizer_invite.expired", {
        actorUserId: null,
        entityId: candidate.id,
        metadata: {
          inviteId: candidate.id,
          organizerId: candidate.organizerId,
          targetUserId: candidate.targetUserId,
        },
        params: {
          userName: candidate.targetUser.fullName,
        },
      }),
    ]);
  }

  return expiredCount;
}

export function toOrganizerInviteItem(
  row: OrganizerInviteRow,
  options: {
    viewerUserId?: number;
    canManageInvites?: boolean;
    now?: Date;
  } = {},
) {
  const now = options.now ?? new Date();
  const isActivePending =
    row.status === "PENDING" && !isOrganizerInviteExpired(row, now);
  const canRespond =
    isActivePending &&
    options.viewerUserId !== undefined &&
    row.targetUserId === options.viewerUserId &&
    row.organizer.status === "ACTIVE";
  const canCancel = isActivePending && Boolean(options.canManageInvites);

  return {
    itemType: "ORGANIZER_INVITE" as const,
    id: row.id,
    status: row.status,
    note: row.note,
    responseNote: row.responseNote,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    remainingDays:
      row.status === "PENDING"
        ? remainingOrganizerInviteDays(row.expiresAt, now)
        : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    resultingMemberId: row.resultingMemberId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    organizer: {
      id: row.organizer.id,
      name: row.organizer.name,
      slug: row.organizer.slug,
      organizerType: row.organizer.organizerType,
      verificationBadge: row.organizer.verificationBadge,
      logoUrl: getPublicFileUrl(row.organizer.logoUrl, baseUrl),
    },
    roles: row.roles.map((r) => ({
      id: r.organizerRoleId,
      name: r.organizerRole?.name ?? r.roleNameSnapshot,
    })),
    targetUser: {
      id: row.targetUser.id,
      fullName: row.targetUser.fullName,
      phone: row.targetUser.phone,
      avatarUrl: getPublicFileUrl(row.targetUser.avatarUrl, baseUrl),
    },
    invitedBy: {
      id: row.invitedBy.id,
      fullName: row.invitedBy.fullName,
      avatarUrl: getPublicFileUrl(row.invitedBy.avatarUrl, baseUrl),
    },
    can: {
      accept: canRespond,
      reject: canRespond,
      cancel: canCancel,
    },
  };
}

async function createInvite(
  ctx: OrganizerContext,
  actorUserId: number,
  input: CreateOrganizerInviteInput,
) {
  const targetUser = await prisma.user.findUnique({
    where: { phone: input.phone },
    select: { id: true, status: true },
  });
  if (!targetUser) {
    throw new AppError(404, messages.error.organizerMember.userNotFound);
  }
  if (targetUser.status !== "ACTIVE") {
    throw new AppError(400, messages.error.organizerMember.userNotActive);
  }

  const existingMember = await prisma.organizerMember.findUnique({
    where: {
      organizerId_userId: {
        organizerId: ctx.organizerId,
        userId: targetUser.id,
      },
    },
    select: { id: true },
  });
  if (existingMember) {
    throw new AppError(409, messages.error.organizerMember.alreadyMember);
  }

  const scopedRoles = await loadScopedRolesOrFail(
    ctx.organizerId,
    input.roleIds,
  );
  const invitedPermissions = scopedRoles.flatMap((role) =>
    role.permissions.map((p) => p.permission),
  );
  if (hasPrivilegeEscalation(ctx, invitedPermissions)) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  const now = new Date();
  await expireStaleOrganizerInvites(now, {
    organizerId: ctx.organizerId,
    targetUserId: targetUser.id,
  });

  const pendingKey = buildOrganizerInvitePendingKey(
    ctx.organizerId,
    targetUser.id,
  );

  try {
    const created = await prisma.organizerMemberInvite.create({
      data: {
        organizerId: ctx.organizerId,
        targetUserId: targetUser.id,
        invitedByUserId: actorUserId,
        status: "PENDING",
        note: input.note ?? null,
        expiresAt: computeOrganizerInviteExpiresAt(now),
        pendingKey,
        roles: {
          create: scopedRoles.map((role) => ({
            organizerRoleId: role.id,
            roleNameSnapshot: role.name,
          })),
        },
      },
      include: organizerInviteInclude,
    });

    return toOrganizerInviteItem(created, {
      canManageInvites: true,
      now,
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new AppError(409, messages.error.organizerInvite.duplicatePending);
    }
    throw err;
  }
}

async function listOrganizerInvites(
  ctx: OrganizerContext,
  query: ListOrganizerInvitesQuery,
) {
  const now = new Date();
  await expireStaleOrganizerInvites(now, { organizerId: ctx.organizerId });

  const where: Prisma.OrganizerMemberInviteWhereInput = {
    organizerId: ctx.organizerId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          targetUser: {
            OR: [
              { fullName: { contains: query.search } },
              { phone: { contains: query.search } },
            ],
          },
        }
      : {}),
  };

  const canManageInvites =
    ctx.isOwner || ctx.permissions.includes("organizer.members.manage");

  const [rows, total] = await Promise.all([
    prisma.organizerMemberInvite.findMany({
      where,
      include: organizerInviteInclude,
      orderBy: query.status
        ? [{ createdAt: "desc" }, { id: "desc" }]
        : [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.organizerMemberInvite.count({ where }),
  ]);

  return {
    items: rows.map((row) =>
      toOrganizerInviteItem(row, { canManageInvites, now }),
    ),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function cancelInvite(ctx: OrganizerContext, inviteId: number) {
  const row = await prisma.organizerMemberInvite.findFirst({
    where: { id: inviteId, organizerId: ctx.organizerId },
    include: organizerInviteInclude,
  });
  if (!row) {
    throw new AppError(404, messages.error.organizerInvite.notFound);
  }
  if (row.status !== "PENDING") {
    throw new AppError(
      409,
      messages.error.organizerInvite.cannotCancelNonPending,
    );
  }

  const now = new Date();
  if (isOrganizerInviteExpired(row, now)) {
    await expireStaleOrganizerInvites(now, { organizerId: ctx.organizerId });
    throw new AppError(409, messages.error.organizerInvite.expired);
  }

  const invitePermissions = row.roles.flatMap(
    (r) => r.organizerRole?.permissions.map((p) => p.permission) ?? [],
  );
  if (hasPrivilegeEscalation(ctx, invitePermissions)) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  const claimed = await prisma.organizerMemberInvite.updateMany({
    where: { id: row.id, organizerId: ctx.organizerId, status: "PENDING" },
    data: { status: "CANCELED", pendingKey: null },
  });
  if (claimed.count === 0) {
    throw new AppError(409, messages.error.organizerInvite.notPending);
  }

  const updated = await prisma.organizerMemberInvite.findUniqueOrThrow({
    where: { id: row.id },
    include: organizerInviteInclude,
  });

  return toOrganizerInviteItem(updated, { canManageInvites: true, now });
}

async function listIncomingForUser(
  userId: number,
  query: ListIncomingOrganizerInvitesQuery,
) {
  const now = new Date();
  await expireStaleOrganizerInvites(now, { targetUserId: userId });

  const where: Prisma.OrganizerMemberInviteWhereInput = {
    targetUserId: userId,
    ...(query.status ? { status: query.status } : {}),
  };

  const [rows, total, pendingCount] = await Promise.all([
    prisma.organizerMemberInvite.findMany({
      where,
      include: organizerInviteInclude,
      orderBy: query.status
        ? [{ createdAt: "desc" }, { id: "desc" }]
        : [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.organizerMemberInvite.count({ where }),
    prisma.organizerMemberInvite.count({
      where: {
        targetUserId: userId,
        status: "PENDING",
        organizer: { status: "ACTIVE" },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
  ]);

  return {
    items: rows.map((row) =>
      toOrganizerInviteItem(row, { viewerUserId: userId, now }),
    ),
    total,
    pendingCount,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function hydrateIncomingByIds(
  ids: readonly number[],
  viewerUserId: number,
) {
  const map = new Map<number, ReturnType<typeof toOrganizerInviteItem>>();
  if (ids.length === 0) return map;

  const now = new Date();
  const rows = await prisma.organizerMemberInvite.findMany({
    where: { id: { in: [...ids] }, targetUserId: viewerUserId },
    include: organizerInviteInclude,
  });

  for (const row of rows) {
    map.set(row.id, toOrganizerInviteItem(row, { viewerUserId, now }));
  }
  return map;
}

async function acceptInvite(requestId: number, userId: number) {
  const row = await prisma.organizerMemberInvite.findUnique({
    where: { id: requestId },
    include: organizerInviteInclude,
  });
  if (!row) {
    throw new AppError(404, messages.error.organizerInvite.notFound);
  }
  if (row.targetUserId !== userId) {
    throw new AppError(403, messages.error.organizerInvite.notAuthorized);
  }
  if (row.status !== "PENDING") {
    throw new AppError(409, messages.error.organizerInvite.notPending);
  }

  const now = new Date();
  if (isOrganizerInviteExpired(row, now)) {
    await expireStaleOrganizerInvites(now, { targetUserId: userId });
    throw new AppError(409, messages.error.organizerInvite.expired);
  }

  if (row.organizer.status !== "ACTIVE") {
    throw new AppError(409, messages.error.organizerInvite.organizerSuspended);
  }
  if (row.targetUser.status !== "ACTIVE") {
    throw new AppError(403, messages.error.organizerMember.userNotActive);
  }

  const roleIds = row.roles
    .map((r) => r.organizerRoleId)
    .filter((id): id is number => id !== null);
  if (roleIds.length === 0) {
    throw new AppError(409, messages.error.organizerInvite.invalidRoles);
  }

  const { updatedInvite, createdMember } = await prisma.$transaction(
    async (tx) => {
      const [freshOrg, freshUser] = await Promise.all([
        tx.organizer.findUnique({
          where: { id: row.organizerId },
          select: { status: true },
        }),
        tx.user.findUnique({
          where: { id: userId },
          select: { status: true },
        }),
      ]);
      if (!freshOrg || freshOrg.status !== "ACTIVE") {
        throw new AppError(409, messages.error.organizerInvite.organizerSuspended);
      }
      if (!freshUser || freshUser.status !== "ACTIVE") {
        throw new AppError(403, messages.error.organizerMember.userNotActive);
      }

      const claimed = await tx.organizerMemberInvite.updateMany({
        where: {
          id: row.id,
          targetUserId: userId,
          status: "PENDING",
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: {
          status: "ACCEPTED",
          pendingKey: null,
          respondedAt: now,
        },
      });
      if (claimed.count === 0) {
        throw new AppError(409, messages.error.organizerInvite.notPending);
      }

      const existingMember = await tx.organizerMember.findUnique({
        where: {
          organizerId_userId: {
            organizerId: row.organizerId,
            userId,
          },
        },
        select: { id: true },
      });
      if (existingMember) {
        throw new AppError(409, messages.error.organizerMember.alreadyMember);
      }

      const validRoles = await tx.organizerRole.findMany({
        where: { organizerId: row.organizerId, id: { in: roleIds } },
        select: { id: true },
      });
      if (validRoles.length !== roleIds.length) {
        throw new AppError(409, messages.error.organizerInvite.invalidRoles);
      }

      const member = await tx.organizerMember.create({
        data: {
          organizerId: row.organizerId,
          userId,
          isOwner: false,
          status: "ACTIVE",
          roles: {
            create: validRoles.map((r) => ({ organizerRoleId: r.id })),
          },
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              avatarUrl: true,
              status: true,
            },
          },
          roles: {
            orderBy: { assignedAt: "asc" },
            select: {
              organizerRole: {
                select: {
                  id: true,
                  name: true,
                  permissions: { select: { permission: true } },
                },
              },
            },
          },
        },
      });

      const invite = await tx.organizerMemberInvite.update({
        where: { id: row.id },
        data: { resultingMemberId: member.id },
        include: organizerInviteInclude,
      });

      return { updatedInvite: invite, createdMember: member };
    },
  );

  return {
    request: toOrganizerInviteItem(updatedInvite, {
      viewerUserId: userId,
      now,
    }),
    member: toOrganizerMemberItem(createdMember),
  };
}

async function rejectInvite(
  requestId: number,
  userId: number,
  responseNote?: string,
) {
  const row = await prisma.organizerMemberInvite.findUnique({
    where: { id: requestId },
    include: organizerInviteInclude,
  });
  if (!row) {
    throw new AppError(404, messages.error.organizerInvite.notFound);
  }
  if (row.targetUserId !== userId) {
    throw new AppError(403, messages.error.organizerInvite.notAuthorized);
  }
  if (row.status !== "PENDING") {
    throw new AppError(409, messages.error.organizerInvite.notPending);
  }

  const now = new Date();
  if (isOrganizerInviteExpired(row, now)) {
    await expireStaleOrganizerInvites(now, { targetUserId: userId });
    throw new AppError(409, messages.error.organizerInvite.expired);
  }

  const claimed = await prisma.organizerMemberInvite.updateMany({
    where: {
      id: row.id,
      targetUserId: userId,
      status: "PENDING",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: {
      status: "REJECTED",
      pendingKey: null,
      respondedAt: now,
      responseNote: responseNote ?? null,
    },
  });
  if (claimed.count === 0) {
    throw new AppError(409, messages.error.organizerInvite.notPending);
  }

  const updated = await prisma.organizerMemberInvite.findUniqueOrThrow({
    where: { id: row.id },
    include: organizerInviteInclude,
  });

  return toOrganizerInviteItem(updated, { viewerUserId: userId, now });
}

export default {
  expireStaleOrganizerInvites,
  createInvite,
  listOrganizerInvites,
  cancelInvite,
  listIncomingForUser,
  hydrateIncomingByIds,
  acceptInvite,
  rejectInvite,
};
