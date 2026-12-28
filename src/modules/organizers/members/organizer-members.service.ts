import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type { OrganizerMemberStatus } from "../../../prisma/generated/prisma/enums.ts";
import AppError from "../../../utils/appError.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { messages } from "../../../language/message.ts";
import {
  resolveMemberRolesAndPermissions,
  type OrganizerContext,
} from "../../../authz/organizer-context.ts";
import { MAX_OWNED_ORGANIZERS_PER_USER } from "../lib/organizer.rules.ts";
import { hasPrivilegeEscalation } from "../lib/organizer-rbac.rules.ts";
import { syncOrganizerSocketRooms } from "../../../realtime/socket.server.ts";

const baseUrl = process.env.BASE_URL;

export interface ListOrganizerMembersQuery {
  page: number;
  pageSize: number;
  status?: OrganizerMemberStatus;
  roleId?: number;
  search?: string;
}

const memberInclude = {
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
    orderBy: { assignedAt: "asc" as const },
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
} as const;

type MemberRow = Prisma.OrganizerMemberGetPayload<{
  include: typeof memberInclude;
}>;

export function toOrganizerMemberItem(row: MemberRow) {
  const { roles, permissions } = resolveMemberRolesAndPermissions(
    row.isOwner,
    row.roles,
  );
  return {
    id: row.id,
    organizerId: row.organizerId,
    isOwner: row.isOwner,
    status: row.status,
    user: {
      id: row.user.id,
      fullName: row.user.fullName,
      phone: row.user.phone,
      avatarUrl: getPublicFileUrl(row.user.avatarUrl, baseUrl),
      status: row.user.status,
    },
    roles,
    permissions,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function loadScopedRolesOrFail(
  organizerId: number,
  roleIds: readonly number[],
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const uniqueIds = [...new Set(roleIds)];
  if (uniqueIds.length === 0) return [];

  const found = await tx.organizerRole.findMany({
    where: {
      organizerId,
      id: { in: uniqueIds },
    },
    include: {
      permissions: { select: { permission: true } },
    },
  });

  if (found.length !== uniqueIds.length) {
    throw new AppError(400, messages.error.organizerRole.someRolesNotFound);
  }

  return found;
}

function getMemberRawPermissions(row: MemberRow): string[] {
  return row.roles.flatMap((r) =>
    r.organizerRole.permissions.map((p) => p.permission),
  );
}

async function listMembers(
  ctx: OrganizerContext,
  query: ListOrganizerMembersQuery,
) {
  const where: Prisma.OrganizerMemberWhereInput = {
    organizerId: ctx.organizerId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.roleId
      ? { roles: { some: { organizerRoleId: query.roleId } } }
      : {}),
    ...(query.search
      ? {
          user: {
            OR: [
              { fullName: { contains: query.search } },
              { phone: { contains: query.search } },
            ],
          },
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.organizerMember.findMany({
      where,
      include: memberInclude,
      orderBy: [{ isOwner: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.organizerMember.count({ where }),
  ]);

  return {
    items: rows.map(toOrganizerMemberItem),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getMemberById(ctx: OrganizerContext, memberId: number) {
  const row = await prisma.organizerMember.findFirst({
    where: { id: memberId, organizerId: ctx.organizerId },
    include: memberInclude,
  });
  if (!row) {
    throw new AppError(404, messages.error.organizerMember.notFound);
  }
  return toOrganizerMemberItem(row);
}

async function replaceMemberRoles(
  ctx: OrganizerContext,
  memberId: number,
  roleIds: number[],
) {
  const target = await prisma.organizerMember.findFirst({
    where: { id: memberId, organizerId: ctx.organizerId },
    include: memberInclude,
  });
  if (!target) {
    throw new AppError(404, messages.error.organizerMember.notFound);
  }
  if (target.isOwner) {
    throw new AppError(400, messages.error.organizerMember.cannotModifyOwner);
  }
  if (target.id === ctx.memberId) {
    throw new AppError(400, messages.error.organizerMember.cannotModifySelf);
  }

  // Non-owner cannot alter a member who already holds permissions beyond actor's own.
  if (hasPrivilegeEscalation(ctx, getMemberRawPermissions(target))) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  const scopedRoles = await loadScopedRolesOrFail(ctx.organizerId, roleIds);
  const newRolePermissions = scopedRoles.flatMap((role) =>
    role.permissions.map((p) => p.permission),
  );
  if (hasPrivilegeEscalation(ctx, newRolePermissions)) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.organizerMemberRole.deleteMany({
      where: { organizerMemberId: target.id },
    });
    await tx.organizerMemberRole.createMany({
      data: scopedRoles.map((role) => ({
        organizerMemberId: target.id,
        organizerRoleId: role.id,
      })),
    });

    return tx.organizerMember.findUniqueOrThrow({
      where: { id: target.id },
      include: memberInclude,
    });
  });

  await syncOrganizerSocketRooms(ctx.organizerId, target.userId);
  return toOrganizerMemberItem(updated);
}

async function updateMemberStatus(
  ctx: OrganizerContext,
  memberId: number,
  status: OrganizerMemberStatus,
) {
  const target = await prisma.organizerMember.findFirst({
    where: { id: memberId, organizerId: ctx.organizerId },
    include: memberInclude,
  });
  if (!target) {
    throw new AppError(404, messages.error.organizerMember.notFound);
  }
  if (target.isOwner) {
    throw new AppError(400, messages.error.organizerMember.cannotModifyOwner);
  }
  if (target.id === ctx.memberId) {
    throw new AppError(400, messages.error.organizerMember.cannotModifySelf);
  }

  if (hasPrivilegeEscalation(ctx, getMemberRawPermissions(target))) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  if (status === "ACTIVE" && target.user.status !== "ACTIVE") {
    throw new AppError(400, messages.error.organizerMember.userNotActive);
  }

  const updated = await prisma.organizerMember.update({
    where: { id: target.id },
    data: { status },
    include: memberInclude,
  });

  await syncOrganizerSocketRooms(ctx.organizerId, target.userId);
  return toOrganizerMemberItem(updated);
}

async function removeMember(ctx: OrganizerContext, memberId: number) {
  const target = await prisma.organizerMember.findFirst({
    where: { id: memberId, organizerId: ctx.organizerId },
    include: memberInclude,
  });
  if (!target) {
    throw new AppError(404, messages.error.organizerMember.notFound);
  }
  if (target.isOwner) {
    throw new AppError(400, messages.error.organizerMember.cannotModifyOwner);
  }
  if (target.id === ctx.memberId) {
    throw new AppError(400, messages.error.organizerMember.cannotModifySelf);
  }

  if (hasPrivilegeEscalation(ctx, getMemberRawPermissions(target))) {
    throw new AppError(403, messages.error.organizerMember.privilegeEscalation);
  }

  await prisma.organizerMember.delete({
    where: { id: target.id },
  });

  await syncOrganizerSocketRooms(ctx.organizerId, target.userId);
  return {
    removedMemberId: target.id,
    removedUserId: target.userId,
    removedUserName: target.user.fullName,
  };
}

async function leaveOrganizer(ctx: OrganizerContext, userId: number) {
  if (ctx.isOwner) {
    throw new AppError(400, messages.error.organizerMember.ownerCannotLeave);
  }

  await prisma.organizerMember.delete({
    where: { id: ctx.memberId },
  });

  await syncOrganizerSocketRooms(ctx.organizerId, userId);
}

async function transferOwnership(
  ctx: OrganizerContext,
  targetMemberId: number,
  previousOwnerRoleIds?: number[],
) {
  if (!ctx.isOwner) {
    throw new AppError(403, messages.error.organizer.ownerRequired);
  }

  if (targetMemberId === ctx.memberId) {
    throw new AppError(
      400,
      messages.error.organizerMember.transferToSelfNotAllowed,
    );
  }

  const { newOwner, previousOwner } = await prisma.$transaction(async (tx) => {
    const demoted = await tx.organizerMember.updateMany({
      where: {
        id: ctx.memberId,
        organizerId: ctx.organizerId,
        isOwner: true,
        status: "ACTIVE",
      },
      data: { isOwner: false },
    });
    if (demoted.count !== 1) {
      throw new AppError(409, messages.error.organizerMember.ownershipConflict);
    }

    const target = await tx.organizerMember.findFirst({
      where: { id: targetMemberId, organizerId: ctx.organizerId },
      include: memberInclude,
    });
    if (!target) {
      throw new AppError(404, messages.error.organizerMember.notFound);
    }
    if (target.id === ctx.memberId) {
      throw new AppError(
        400,
        messages.error.organizerMember.transferToSelfNotAllowed,
      );
    }
    if (target.status !== "ACTIVE" || target.user.status !== "ACTIVE") {
      throw new AppError(
        400,
        messages.error.organizerMember.transferTargetMustBeActive,
      );
    }

    const targetOwnedCount = await tx.organizerMember.count({
      where: { userId: target.userId, isOwner: true, status: "ACTIVE" },
    });
    if (targetOwnedCount >= MAX_OWNED_ORGANIZERS_PER_USER) {
      throw new AppError(
        400,
        messages.error.organizerMember.transferTargetLimitReached,
      );
    }

    let scopedPreviousOwnerRoles: { id: number }[] | undefined;
    if (previousOwnerRoleIds !== undefined) {
      const uniqueIds = [...new Set(previousOwnerRoleIds)];
      const roles = await tx.organizerRole.findMany({
        where: { id: { in: uniqueIds }, organizerId: ctx.organizerId },
        select: { id: true },
      });
      if (roles.length !== uniqueIds.length) {
        throw new AppError(400, messages.error.organizerRole.someRolesNotFound);
      }
      scopedPreviousOwnerRoles = roles;
    }

    if (scopedPreviousOwnerRoles !== undefined) {
      await tx.organizerMemberRole.deleteMany({
        where: { organizerMemberId: ctx.memberId },
      });
      if (scopedPreviousOwnerRoles.length > 0) {
        await tx.organizerMemberRole.createMany({
          data: scopedPreviousOwnerRoles.map((role) => ({
            organizerMemberId: ctx.memberId,
            organizerRoleId: role.id,
          })),
        });
      }
    }

    await tx.organizerMember.update({
      where: { id: target.id },
      data: { isOwner: true },
    });
    // Owners implicitly have all organizer permissions; clear staff role links
    // so role member counts stay accurate.
    await tx.organizerMemberRole.deleteMany({
      where: { organizerMemberId: target.id },
    });

    const [updatedNewOwner, updatedPreviousOwner] = await Promise.all([
      tx.organizerMember.findUniqueOrThrow({
        where: { id: target.id },
        include: memberInclude,
      }),
      tx.organizerMember.findUniqueOrThrow({
        where: { id: ctx.memberId },
        include: memberInclude,
      }),
    ]);

    return {
      newOwner: updatedNewOwner,
      previousOwner: updatedPreviousOwner,
    };
  });

  await Promise.all([
    syncOrganizerSocketRooms(ctx.organizerId, newOwner.userId),
    syncOrganizerSocketRooms(ctx.organizerId, previousOwner.userId),
  ]);

  return {
    newOwner: toOrganizerMemberItem(newOwner),
    previousOwner: toOrganizerMemberItem(previousOwner),
  };
}

export default {
  listMembers,
  getMemberById,
  replaceMemberRoles,
  updateMemberStatus,
  removeMember,
  leaveOrganizer,
  transferOwnership,
};
