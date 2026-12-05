import prisma from "../../../../config/db.config.ts";
import type { Actor } from "../../../../authz/actor.ts";
import { loadMyRosterRows, sortRoles } from "./league-edition.access.ts";
import type { LeagueRole } from "./league-edition.types.ts";

export interface MyEditionAggregate {
  roles: LeagueRole[];
  teamsCount: number;
}

/** Roles and number of the caller's league teams for each given edition. */
export async function aggregateMyEditions(
  editionIds: number[],
  userId: number,
  actor: Actor,
): Promise<Map<number, MyEditionAggregate>> {
  const result = new Map<number, MyEditionAggregate>();
  if (editionIds.length === 0) return result;

  const [managedTeams, rosterRows] = await Promise.all([
    actor.managedOrgIds.size === 0
      ? Promise.resolve([])
      : prisma.leagueTeam.findMany({
          where: {
            leagueEditionId: { in: editionIds },
            status: "ACTIVE",
            team: {
              status: { not: "DELETED" },
              organizationId: { in: [...actor.managedOrgIds] },
            },
          },
          select: { id: true, leagueEditionId: true },
        }),
    loadMyRosterRows(userId, { leagueEditionIds: editionIds }),
  ]);

  const acc = new Map<number, { roles: Set<LeagueRole>; teamIds: Set<number> }>();
  const entryFor = (editionId: number) => {
    let entry = acc.get(editionId);
    if (!entry) {
      entry = { roles: new Set(), teamIds: new Set() };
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

  for (const [editionId, entry] of acc) {
    result.set(editionId, {
      roles: sortRoles(entry.roles),
      teamsCount: entry.teamIds.size,
    });
  }
  return result;
}