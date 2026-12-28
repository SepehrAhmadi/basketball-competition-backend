import prisma from "../config/db.config.ts";

export interface Membership {
  role: "COACH" | "PLAYER";
  isHeadCoach: boolean;
}

export interface Actor {
  userId: number | null;
  isAdmin: boolean;
  managedOrgIds: ReadonlySet<number>;
  memberOrgIds: ReadonlySet<number>;
  memberTeamIds: ReadonlySet<number>;
  membershipFor(teamId: number): Membership | undefined;
}

function emptyMembershipLookup(): (teamId: number) => Membership | undefined {
  return () => undefined;
}

export const guestActor: Actor = {
  userId: null,
  isAdmin: false,
  managedOrgIds: new Set<number>(),
  memberOrgIds: new Set<number>(),
  memberTeamIds: new Set<number>(),
  membershipFor: emptyMembershipLookup(),
};

export interface LoadedMemberships {
  managerRows: readonly { organizationId: number }[];
  memberRows: readonly {
    organizationId: number;
    teamId: number;
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
  }[];
}

function membershipPriority(m: Membership): number {
  if (m.role === "COACH" && m.isHeadCoach) return 3;
  if (m.role === "COACH") return 2;
  return 1;
}

/**
 * Builds an app-route Actor strictly from domain memberships (`isAdmin: false`).
 * Admin panel privileges (`UserAdmin`) never grant access on non-admin routes;
 * admin endpoints construct `adminActor(userId)` after `verifyAdminLevel` + `verifyPermission`.
 */
export function buildAppActor(
  userId: number,
  { managerRows, memberRows }: LoadedMemberships,
): Actor {
  const managedOrgIds = new Set<number>(managerRows.map((r) => r.organizationId));
  const memberOrgIds = new Set<number>();
  const memberTeamIds = new Set<number>();
  const membershipByTeamId = new Map<number, Membership>();

  for (const m of memberRows) {
    memberOrgIds.add(m.organizationId);
    memberTeamIds.add(m.teamId);
    const candidate: Membership = {
      role: m.role,
      isHeadCoach: m.isHeadCoach,
    };
    const existing = membershipByTeamId.get(m.teamId);
    if (!existing || membershipPriority(candidate) > membershipPriority(existing)) {
      membershipByTeamId.set(m.teamId, candidate);
    }
  }

  return {
    userId,
    isAdmin: false,
    managedOrgIds,
    memberOrgIds,
    memberTeamIds,
    membershipFor: (teamId: number) => membershipByTeamId.get(teamId),
  };
}

export async function loadActor(userId: number): Promise<Actor> {
  const [managerRows, memberRows] = await Promise.all([
    prisma.organizationManager.findMany({
      where: { userId },
      select: { organizationId: true },
    }),
    prisma.teamMember.findMany({
      where: { userId, status: "ACTIVE" },
      select: {
        organizationId: true,
        teamId: true,
        role: true,
        isHeadCoach: true,
      },
    }),
  ]);

  return buildAppActor(userId, { managerRows, memberRows });
}

export function adminActor(callerUserId: number): Actor {
  return {
    userId: callerUserId,
    isAdmin: true,
    managedOrgIds: new Set<number>(),
    memberOrgIds: new Set<number>(),
    memberTeamIds: new Set<number>(),
    membershipFor: () => undefined,
  };
}

/**
 * Builds an Actor for tenant-verified `/api/v1/organizer/*` routes.
 * MUST ONLY be called after `resolveOrganizerContext` + `verifyOrganizerPermission`
 * AND paired with explicit `organizerId` ownership checks in the service layer.
 */
export function organizerActor(callerUserId: number): Actor {
  return adminActor(callerUserId);
}
