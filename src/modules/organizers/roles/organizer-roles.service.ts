import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { OrganizerContext } from "../../../authz/organizer-context.ts";
import {
  expandOrganizerPermissions,
  listOrganizerPermissionCatalog,
  type OrganizerPermission,
} from "../../../shared/permissions/organizer.permissions.ts";
import {
  hasPrivilegeEscalation,
  MAX_ROLES_PER_ORGANIZER,
} from "../lib/organizer-rbac.rules.ts";
import { syncOrganizerRoleSocketRooms } from "../../../realtime/socket.server.ts";

export interface ListOrganizerRolesQuery {
  search?: string;
}

export interface CreateOrganizerRoleInput {
  name: string;
  description?: string | null;
  permissions: OrganizerPermission[];
}

export interface UpdateOrganizerRoleInput {
  name?: string;
  description?: string | null;
  permissions?: OrganizerPermission[];
}

function isRoleNameUniqueError(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code !== "P2002") return false;
  const target = err.meta?.target;
  if (typeof target === "string") return target.includes("name");
  if (Array.isArray(target)) return target.some((t) => String(t).includes("name"));
  return true;
}

function buildRoleInclude(now: Date) {
  return {
    permissions: {
      orderBy: { permission: "asc" as const },
      select: { permission: true },
    },
    _count: {
      select: {
        memberRoles: true,
        inviteRoles: {
          where: {
            invite: {
              status: "PENDING" as const,
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          },
        },
      },
    },
  };
}

type RoleRowWithCounts = Prisma.OrganizerRoleGetPayload<{
  include: ReturnType<typeof buildRoleInclude>;
}>;

function toOrganizerRoleItem(row: RoleRowWithCounts) {
  return {
    id: row.id,
    organizerId: row.organizerId,
    name: row.name,
    description: row.description,
    permissions: expandOrganizerPermissions(
      row.permissions.map((p) => p.permission),
    ),
    membersCount: row._count.memberRoles,
    pendingInvitesCount: row._count.inviteRoles,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function getPermissionCatalog() {
  return listOrganizerPermissionCatalog();
}

async function listRoles(
  ctx: OrganizerContext,
  query: ListOrganizerRolesQuery,
) {
  const now = new Date();
  const where: Prisma.OrganizerRoleWhereInput = {
    organizerId: ctx.organizerId,
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search } },
            { description: { contains: query.search } },
          ],
        }
      : {}),
  };

  const rows = await prisma.organizerRole.findMany({
    where,
    include: buildRoleInclude(now),
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return {
    items: rows.map(toOrganizerRoleItem),
  };
}

async function getRoleById(ctx: OrganizerContext, roleId: number) {
  const now = new Date();
  const row = await prisma.organizerRole.findFirst({
    where: { id: roleId, organizerId: ctx.organizerId },
    include: buildRoleInclude(now),
  });
  if (!row) {
    throw new AppError(404, messages.error.organizerRole.notFound);
  }
  return toOrganizerRoleItem(row);
}

async function createRole(
  ctx: OrganizerContext,
  input: CreateOrganizerRoleInput,
) {
  const currentCount = await prisma.organizerRole.count({
    where: { organizerId: ctx.organizerId },
  });
  if (currentCount >= MAX_ROLES_PER_ORGANIZER) {
    throw new AppError(400, messages.error.organizerRole.limitReached);
  }

  const expandedPermissions = expandOrganizerPermissions(input.permissions);
  if (hasPrivilegeEscalation(ctx, expandedPermissions)) {
    throw new AppError(403, messages.error.organizerRole.privilegeEscalation);
  }

  const existing = await prisma.organizerRole.findUnique({
    where: {
      organizerId_name: { organizerId: ctx.organizerId, name: input.name },
    },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, messages.error.organizerRole.nameExists);
  }

  const now = new Date();
  try {
    const created = await prisma.organizerRole.create({
      data: {
        organizerId: ctx.organizerId,
        name: input.name,
        description: input.description ?? null,
        permissions: {
          create: expandedPermissions.map((permission) => ({ permission })),
        },
      },
      include: buildRoleInclude(now),
    });

    return toOrganizerRoleItem(created);
  } catch (err) {
    if (isRoleNameUniqueError(err)) {
      throw new AppError(409, messages.error.organizerRole.nameExists);
    }
    throw err;
  }
}

async function updateRole(
  ctx: OrganizerContext,
  roleId: number,
  input: UpdateOrganizerRoleInput,
) {
  const existing = await prisma.organizerRole.findFirst({
    where: { id: roleId, organizerId: ctx.organizerId },
    include: { permissions: { select: { permission: true } } },
  });
  if (!existing) {
    throw new AppError(404, messages.error.organizerRole.notFound);
  }

  // Non-owners cannot edit a role that already grants permissions beyond their own.
  const existingPermissions = existing.permissions.map((p) => p.permission);
  if (hasPrivilegeEscalation(ctx, existingPermissions)) {
    throw new AppError(403, messages.error.organizerRole.privilegeEscalation);
  }

  const expandedNewPermissions =
    input.permissions !== undefined
      ? expandOrganizerPermissions(input.permissions)
      : undefined;
  if (
    expandedNewPermissions !== undefined &&
    hasPrivilegeEscalation(ctx, expandedNewPermissions)
  ) {
    throw new AppError(403, messages.error.organizerRole.privilegeEscalation);
  }

  if (input.name !== undefined && input.name !== existing.name) {
    const duplicate = await prisma.organizerRole.findUnique({
      where: {
        organizerId_name: { organizerId: ctx.organizerId, name: input.name },
      },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== existing.id) {
      throw new AppError(409, messages.error.organizerRole.nameExists);
    }
  }

  const now = new Date();
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const updateData: Prisma.OrganizerRoleUpdateInput = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.description !== undefined) {
        updateData.description = input.description;
      }

      if (Object.keys(updateData).length > 0) {
        await tx.organizerRole.update({
          where: { id: existing.id },
          data: updateData,
        });
      }

      if (expandedNewPermissions !== undefined) {
        await tx.organizerRolePermission.deleteMany({
          where: { organizerRoleId: existing.id },
        });
        await tx.organizerRolePermission.createMany({
          data: expandedNewPermissions.map((permission) => ({
            organizerRoleId: existing.id,
            permission,
          })),
        });
      }

      return tx.organizerRole.findUniqueOrThrow({
        where: { id: existing.id },
        include: buildRoleInclude(now),
      });
    });

    if (expandedNewPermissions !== undefined) {
      await syncOrganizerRoleSocketRooms(ctx.organizerId, existing.id);
    }

    return toOrganizerRoleItem(updated);
  } catch (err) {
    if (isRoleNameUniqueError(err)) {
      throw new AppError(409, messages.error.organizerRole.nameExists);
    }
    throw err;
  }
}

async function deleteRole(ctx: OrganizerContext, roleId: number) {
  const existing = await prisma.organizerRole.findFirst({
    where: { id: roleId, organizerId: ctx.organizerId },
    include: { permissions: { select: { permission: true } } },
  });
  if (!existing) {
    throw new AppError(404, messages.error.organizerRole.notFound);
  }

  const existingPermissions = existing.permissions.map((p) => p.permission);
  if (hasPrivilegeEscalation(ctx, existingPermissions)) {
    throw new AppError(403, messages.error.organizerRole.privilegeEscalation);
  }

  const now = new Date();
  // Expire stale pending invites first so already-expired invites never block deletion.
  await prisma.organizerMemberInvite.updateMany({
    where: {
      organizerId: ctx.organizerId,
      status: "PENDING",
      expiresAt: { lte: now },
    },
    data: {
      status: "EXPIRED",
      pendingKey: null,
    },
  });

  const [memberAssignmentsCount, pendingInviteAssignmentsCount] =
    await Promise.all([
      prisma.organizerMemberRole.count({
        where: { organizerRoleId: existing.id },
      }),
      prisma.organizerMemberInviteRole.count({
        where: {
          organizerRoleId: existing.id,
          invite: { status: "PENDING" },
        },
      }),
    ]);

  if (memberAssignmentsCount > 0 || pendingInviteAssignmentsCount > 0) {
    throw new AppError(409, messages.error.organizerRole.inUse);
  }

  await prisma.organizerRole.delete({
    where: { id: existing.id },
  });
}

export default {
  getPermissionCatalog,
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};
