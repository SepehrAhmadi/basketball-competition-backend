import prisma from "../config/db.config.ts";
import type {
  OrganizerEntityKind,
  OrganizerMemberStatus,
  OrganizerStatus,
  OrganizerType,
  OrganizerVerificationBadge,
} from "../prisma/generated/prisma/enums.ts";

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

export interface OrganizerContext {
  organizerId: number;
  memberId: number;
  isOwner: boolean;
  organizer: OrganizerSummary;
  // Empty in F2.1; populated with union + expanded role permissions in F2.2.
  permissions: readonly string[];
}

export interface OrganizerMembershipRecord {
  id: number;
  isOwner: boolean;
  status: OrganizerMemberStatus;
  organizer: OrganizerSummary;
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
    },
  });
};
