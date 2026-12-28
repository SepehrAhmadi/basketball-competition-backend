import prisma from "../config/db.config.ts";
import type {
  PlatformAdminStatus,
  UserStatus,
} from "../prisma/generated/prisma/enums.ts";
import {
  expandPlatformPermissions,
  PLATFORM_PERMISSION_CODES,
  type PlatformPermission,
} from "../shared/permissions/platform.permissions.ts";

export interface PlatformRoleSummary {
  id: number;
  name: string;
}

export interface PlatformAdminContext {
  platformAdminId: number;
  userId: number;
  isSuperAdmin: boolean;
  roles: readonly PlatformRoleSummary[];
  permissions: readonly PlatformPermission[];
}

export interface PlatformAdminRoleRecord {
  platformRole: {
    id: number;
    name: string;
    permissions: { permission: string }[];
  };
}

export interface PlatformAdminRecord {
  id: number;
  userId: number;
  isSuperAdmin: boolean;
  status: PlatformAdminStatus;
  user: { status: UserStatus };
  roles: PlatformAdminRoleRecord[];
}

export type PlatformAdminContextLoader = (
  userId: number,
) => Promise<PlatformAdminRecord | null>;

export function resolvePlatformRolesAndPermissions(
  isSuperAdmin: boolean,
  roleRecords: readonly PlatformAdminRoleRecord[],
): {
  roles: PlatformRoleSummary[];
  permissions: PlatformPermission[];
} {
  const roles = roleRecords.map((r) => ({
    id: r.platformRole.id,
    name: r.platformRole.name,
  }));

  if (isSuperAdmin) {
    return {
      roles,
      permissions: [...PLATFORM_PERMISSION_CODES],
    };
  }

  const rawPermissions = roleRecords.flatMap((r) =>
    r.platformRole.permissions.map((p) => p.permission),
  );

  return {
    roles,
    permissions: expandPlatformPermissions(rawPermissions),
  };
}

export const loadPlatformAdminRecord: PlatformAdminContextLoader = async (
  userId: number,
) => {
  return prisma.platformAdmin.findUnique({
    where: { userId },
    select: {
      id: true,
      userId: true,
      isSuperAdmin: true,
      status: true,
      user: { select: { status: true } },
      roles: {
        orderBy: { assignedAt: "asc" },
        select: {
          platformRole: {
            select: {
              id: true,
              name: true,
              permissions: {
                select: { permission: true },
              },
            },
          },
        },
      },
    },
  });
};
