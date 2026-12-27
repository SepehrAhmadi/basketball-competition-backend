import bcrypt from "bcrypt";
import prisma from "../../../../config/db.config.ts";
import { messages } from "../../../../language/message.ts";
import AppError from "../../../../utils/appError.ts";
import findOrFail from "../../../../utils/findOrFail.ts";
import { jalaliToGregorian } from "../../../../utils/date.util.ts";
import type { AdminLevel, Role } from "../../../../prisma/generated/prisma/enums.ts";
import type { ListUsersQuery, RestoreUserInput } from "../user.types.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import {
  assertUniqueUserFields,
  buildUserDeleteLock,
  loadOpenLeagueUserIds,
  loadRestoreConflicts,
  softDeleteUser,
  throwIfUserUniqueConstraint,
  toUserProfile,
} from "../user.service.ts";
import { PERMISSION_CATALOG, expandPermissions, getDirectRequirements, type Permission } from "../../../../shared/permissions/legacy.permissions.ts";
import {
  disconnectUserSockets,
  syncAdminSocketRooms,
} from "../../../../realtime/socket.server.ts";
import { revokeAllUserSessions } from "../../auth/lib/auth.session.ts";

interface AdminCreateUserInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  birthDate?: string | null;
  nationalId: string;
  roles: Role[];
}

async function adminCreateUser(input: AdminCreateUserInput) {
  await assertUniqueUserFields({
    phone: input.phone,
    email: input.email,
    nationalId: input.nationalId,
  });

  const passwordHash = await bcrypt.hash(input.password, 10);

  try {
    return await prisma.user.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        passwordHash,
        birthDate:
          input.birthDate == null || input.birthDate === ""
            ? null
            : jalaliToGregorian(input.birthDate),
        nationalId: input.nationalId,
        roles: { create: input.roles.map((role) => ({ role })) },
      },
    });
  } catch (err) {
    throwIfUserUniqueConstraint(err);
  }
}

async function adminDeleteUser(targetUserId: number) {
  return softDeleteUser(targetUserId);
}

async function getAdminUserById(targetUserId: number) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { roles: true, userAdmin: true },
  });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }

  if (user.status === "DELETED") {
    const restoreConflicts = await loadRestoreConflicts(user);
    return {
      ...toUserProfile(user),
      lock: null,
      restoreConflicts,
    };
  }

  const openIds = await loadOpenLeagueUserIds([user.id]);
  return {
    ...toUserProfile(user),
    lock: buildUserDeleteLock(openIds.has(user.id)),
    restoreConflicts: null,
  };
}

async function adminRestoreUser(targetUserId: number, input: RestoreUserInput) {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }
  if (user.status !== "DELETED") {
    throw new AppError(400, messages.error.user.notDeleted);
  }

  const phone = input.phone?.trim() || user.archivedPhone;
  const email = input.email?.trim() || user.archivedEmail;
  const nationalId = input.nationalId?.trim() || user.archivedNationalId;

  if (!phone || !email || !nationalId) {
    throw new AppError(400, messages.error.user.restoreFieldsRequired);
  }
  if (!/^\d{10}$/.test(nationalId)) {
    throw new AppError(400, messages.error.auth.nationalIdInvalid);
  }

  await assertUniqueUserFields({ phone, email, nationalId }, targetUserId);

  try {
    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        status: "ACTIVE",
        phone,
        email,
        nationalId,
        archivedPhone: null,
        archivedEmail: null,
        archivedNationalId: null,
        deletedAt: null,
      },
      include: { roles: true, userAdmin: true },
    });
    return toUserProfile(updated);
  } catch (err) {
    throwIfUserUniqueConstraint(err);
  }
}

/**
 * Check whether a target user should be accessible to the requester.
 * A plain ADMIN may not act on anyone who holds any admin level.
 * A SUPER_ADMIN may act on everyone.
 */
async function assertTargetAccessible(
  targetUserId: number,
  requesterAdminLevel: AdminLevel | null,
) {
  if (requesterAdminLevel === "SUPER_ADMIN") return; // full access

  const target = await prisma.userAdmin.findUnique({
    where: { userId: targetUserId },
  });
  if (target) {
    throw new AppError(403, messages.error.auth.forbidden);
  }
}

async function listUsers(
  query: ListUsersQuery,
  requesterAdminLevel: AdminLevel | null,
) {
  const where: Prisma.UserWhereInput = {};

  // Regular ADMINs must not see users holding any admin level.
  if (requesterAdminLevel !== "SUPER_ADMIN") {
    where.userAdmin = null;
  }

  if (query.role) {
    where.roles = { some: { role: query.role } };
  }

  if (query.status && query.status !== "ALL") {
    where.status = query.status;
  }

  if (query.query) {
    where.OR = [
      { fullName: { contains: query.query } },
      { phone: { contains: query.query } },
      { email: { contains: query.query } },
      { nationalId: { contains: query.query } },
      { archivedPhone: { contains: query.query } },
      { archivedEmail: { contains: query.query } },
      { archivedNationalId: { contains: query.query } },
    ];
  }

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      include: { roles: true, userAdmin: true },
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  const activeUserIds = users
    .filter((u) => u.status !== "DELETED")
    .map((u) => u.id);
  const openIds = await loadOpenLeagueUserIds(activeUserIds);

  return {
    items: users.map((user) => ({
      ...toUserProfile(user),
      lock:
        user.status !== "DELETED"
          ? buildUserDeleteLock(openIds.has(user.id))
          : null,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function resetUserPasswordByAdmin(
  userId: number,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, messages.error.user.notFound);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await revokeAllUserSessions(userId, tx);
  });
}

async function setAdminStatus(targetUserId: number, isAdmin: boolean) {
  await findOrFail(prisma.user, targetUserId, messages.error.auth.userNotFound);
  const target = await prisma.userAdmin.findUnique({
    where: { userId: targetUserId },
  });

  if (target?.level === "SUPER_ADMIN" && !isAdmin) {
    throw new AppError(400, messages.error.auth.cannotRevokeAdminFromSuperAdmin);
  }

  if (isAdmin && !target) {
    await prisma.userAdmin.create({
      data: { userId: targetUserId, level: "ADMIN" },
    });
  }

  if (!isAdmin && target) {
    await prisma.$transaction([
      prisma.adminPermission.deleteMany({ where: { userAdminId: target.id } }),
      prisma.userAdmin.delete({ where: { id: target.id } }),
    ]);
  }

  await syncAdminSocketRooms(
    targetUserId,
    isAdmin ? (target?.level ?? "ADMIN") : null,
    isAdmin && target
      ? (
          await prisma.adminPermission.findMany({
            where: { userAdminId: target.id },
            select: { permission: true },
          })
        ).map((p) => p.permission)
      : [],
  );

  const updated = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { roles: true, userAdmin: true },
  });
  return updated ? toUserProfile(updated) : null;
}

function listPermissionCatalog() {
  return PERMISSION_CATALOG.map((group) => ({
    title: group.title,
    permissions: group.permissions.map((p) => ({
      code: p.code,
      label: p.label,
      requires: getDirectRequirements(p.code),
    })),
  }));
}

async function getUserPermissions(targetUserId: number) {
  await findOrFail(prisma.user, targetUserId, messages.error.auth.userNotFound);
  const userAdmin = await prisma.userAdmin.findUnique({
    where: { userId: targetUserId },
  });
  if (!userAdmin) {
    throw new AppError(400, messages.error.auth.userNotAdmin);
  }
  const rows = await prisma.adminPermission.findMany({
    where: { userAdminId: userAdmin.id },
  });
  return rows.map((r) => r.permission);
}

async function replaceUserPermissions(targetUserId: number, permissions: Permission[]) {
  await findOrFail(prisma.user, targetUserId, messages.error.auth.userNotFound);
  const userAdmin = await prisma.userAdmin.findUnique({
    where: { userId: targetUserId },
  });
  if (!userAdmin) {
    throw new AppError(400, messages.error.auth.userNotAdmin);
  }

  const uniquePermissions = expandPermissions(permissions);

  const savedPermissions = await prisma.$transaction(async (tx) => {
    await tx.adminPermission.deleteMany({ where: { userAdminId: userAdmin.id } });
    await tx.adminPermission.createMany({
      data: uniquePermissions.map((permission) => ({ userAdminId: userAdmin.id, permission })),
    });
    const rows = await tx.adminPermission.findMany({ where: { userAdminId: userAdmin.id } });
    return rows.map((r) => r.permission);
  });

  await syncAdminSocketRooms(targetUserId, userAdmin.level, savedPermissions);
  return savedPermissions;
}

export default {
  adminCreateUser,
  adminDeleteUser,
  adminRestoreUser,
  getAdminUserById,
  assertTargetAccessible,
  listUsers,
  resetUserPasswordByAdmin,
  setAdminStatus,
  listPermissionCatalog,
  getUserPermissions,
  replaceUserPermissions,
};
