import prisma from "../config/db.config.ts";
import type {
  OrganizerEntityKind,
  OrganizerMemberStatus,
  OrganizerStatus,
  OrganizerType,
  OrganizerVerificationBadge,
  UserStatus,
} from "../prisma/generated/prisma/enums.ts";
import {
  expandOrganizerPermissions,
  ORGANIZER_PERMISSION_CODES,
  type OrganizerPermission,
} from "../shared/permissions/organizer.permissions.ts";

export interface OrganizerSummary {
  id: number;
  name: string;
  slug: string;
  organizerType: OrganizerType;
  entityKind: OrganizerEntityKind;
  verificationBadge: OrganizerVerificationBadge;
  autoApproveLeagues: boolean;
  status: OrganizerStatus;
}

export interface OrganizerRoleSummary {
  id: number;
  name: string;
}

export interface OrganizerContext {
  organizerId: number;
  memberId: number;
  memberCreatedAt: Date;
  isOwner: boolean;
  organizer: OrganizerSummary;
  roles: readonly OrganizerRoleSummary[];
  permissions: readonly OrganizerPermission[];
}

export interface OrganizerMembershipRoleRecord {
  organizerRole: {
    id: number;
    name: string;
    permissions: { permission: string }[];
  };
}

export interface OrganizerMembershipRecord {
  id: number;
  isOwner: boolean;
  status: OrganizerMemberStatus;
  createdAt?: Date;
  user: { status: UserStatus };
  organizer: OrganizerSummary;
  roles: OrganizerMembershipRoleRecord[];
}

export type OrganizerContextLoader = (
  organizerId: number,
  userId: number,
) => Promise<OrganizerMembershipRecord | null>;

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;

export function parseOrganizerIdHeader(
  rawHeader: string | undefined,
): number | null {
  if (rawHeader === undefined) return null;
  const trimmed = rawHeader.trim();
  if (!POSITIVE_INT_REGEX.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

export function resolveMemberRolesAndPermissions(
  isOwner: boolean,
  roleRecords: readonly OrganizerMembershipRoleRecord[],
): {
  roles: OrganizerRoleSummary[];
  permissions: OrganizerPermission[];
} {
  const roles = roleRecords.map((r) => ({
    id: r.organizerRole.id,
    name: r.organizerRole.name,
  }));

  if (isOwner) {
    return {
      roles,
      permissions: [...ORGANIZER_PERMISSION_CODES],
    };
  }

  const rawPermissions = roleRecords.flatMap((r) =>
    r.organizerRole.permissions.map((p) => p.permission),
  );

  return {
    roles,
    permissions: expandOrganizerPermissions(rawPermissions),
  };
}

export const loadOrganizerMembership: OrganizerContextLoader = async (
  organizerId: number,
  userId: number,
) => {
  return prisma.organizerMember.findUnique({
    where: {
      organizerId_userId: { organizerId, userId },
    },
    select: {
      id: true,
      isOwner: true,
      status: true,
      createdAt: true,
      user: { select: { status: true } },
      organizer: {
        select: {
          id: true,
          name: true,
          slug: true,
          organizerType: true,
          entityKind: true,
          verificationBadge: true,
          autoApproveLeagues: true,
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
