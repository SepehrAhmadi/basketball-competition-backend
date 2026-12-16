import prisma from "../../../../config/db.config.ts";
import type { Actor } from "../../../../authz/actor.ts";
import { loadMyRosterRows, sortRoles } from "./league-edition.access.ts";
import type { LeagueRole } from "./league-edition.types.ts";

export interface MyEditionAggregate {
  roles: LeagueRole[];
  teamsCount: number;
  pendingRequestsCount: number;
  hasPendingRegistration: boolean;
}

/** Roles and number of the caller's active league teams + pending registration count per edition. */
export async function aggregateMyEditions(
  editionIds: number[],
  userId: number,
  actor: Actor,
): Promise<Map<number, MyEditionAggregate>> {
  const result = new Map<number, MyEditionAggregate>();
  if (editionIds.length === 0) return result;

  const managedOrgIds = [...actor.managedOrgIds];

  const [managedTeams, rosterRows, pendingRows] = await Promise.all([
    managedOrgIds.length === 0
      ? Promise.resolve([])
      : prisma.leagueTeam.findMany({
          where: {
            leagueEditionId: { in: editionIds },
            status: "ACTIVE",
            team: {
              status: { not: "DELETED" },
              organizationId: { in: managedOrgIds },
            },
          },
          select: { id: true, leagueEditionId: true },
        }),
    loadMyRosterRows(userId, { leagueEditionIds: editionIds }),
    managedOrgIds.length === 0
      ? Promise.resolve([])
      : prisma.leagueRegistrationRequest.groupBy({
          by: ["leagueEditionId"],
          where: {
            leagueEditionId: { in: editionIds },
            status: "PENDING",
            organizationId: { in: managedOrgIds },
            team: { status: { not: "DELETED" } },
          },
          _count: { _all: true },
        }),
  ]);

  const acc = new Map<
    number,
    { roles: Set<LeagueRole>; teamIds: Set<number>; pendingCount: number }
  >();
  const entryFor = (editionId: number) => {
    let entry = acc.get(editionId);
    if (!entry) {
      entry = { roles: new Set(), teamIds: new Set(), pendingCount: 0 };
      acc.set(editionId, entry);
    }
    return entry;
  };

  for (const team of managedTeams) {
    const entry = entryFor(team.leagueEditionId);
    entry.roles.add("MANAGER");
    entry.teamIds.add(team.id);
  }
  for (const row of rosterRows) {
    const entry = entryFor(row.leagueEditionId);
    entry.roles.add(
      row.role === "COACH" && row.isHeadCoach ? "HEAD_COACH" : row.role,
    );
    entry.teamIds.add(row.leagueTeamId);
  }
  for (const p of pendingRows) {
    const entry = entryFor(p.leagueEditionId);
    entry.pendingCount = p._count._all;
  }

  for (const [editionId, entry] of acc) {
    result.set(editionId, {
      roles: sortRoles(entry.roles),
      teamsCount: entry.teamIds.size,
      pendingRequestsCount: entry.pendingCount,
      hasPendingRegistration: entry.pendingCount > 0,
    });
  }
  return result;
}
