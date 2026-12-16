import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type { Actor } from "../../../../authz/actor.ts";
import {
  editionSummarySelect,
  toEditionSummary,
} from "./league-edition.mapper.ts";
import type {
  LeagueEditionContext,
  LeagueRole,
  LeagueTeamAccess,
  MyRosterRow,
} from "./league-edition.types.ts";
import { LEAGUE_ROLE_ORDER } from "./league-edition.types.ts";
import { isEditionPubliclyVisible } from "./league-edition.visibility.ts";

export type { LeagueEditionContext, LeagueRole, LeagueTeamAccess, MyRosterRow };
export { LEAGUE_ROLE_ORDER };

export async function loadLeagueEditionContext(
  editionId: number,
  actor: Actor,
  options?: { allowInactive?: boolean },
): Promise<LeagueEditionContext> {
  const row = await prisma.leagueEdition.findUnique({
    where: { id: editionId },
    select: {
      ...editionSummarySelect,
      _count: {
        select: {
          teams: {
            where: { status: "ACTIVE", team: { status: { not: "DELETED" } } },
          },
        },
      },
      ageCategoryCutoff: {
        select: {
          ...editionSummarySelect.ageCategoryCutoff.select,
          seasonId: true,
          ageCategoryId: true,
          minBirthDate: true,
        },
      },
      series: {
        select: {
          ...editionSummarySelect.series.select,
          status: true,
        },
      },
    },
  });
  if (!row) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (!options?.allowInactive && !isEditionPubliclyVisible(row, actor))
    throw new AppError(404, messages.error.leagueEdition.notFound);
  return {
    id: row.id,
    series: {
      ...row.series,
      logoUrl: getPublicFileUrl(row.series.logoUrl, process.env.BASE_URL),
    },
    status: row.status,
    rosterDeadline: row.rosterDeadline,
    maxTeams: row.maxTeams,
    registrationMode: row.registrationMode,
    minPlayersPerTeam: row.minPlayersPerTeam,
    maxPlayersPerTeam: row.maxPlayersPerTeam,
    activeTeamsCount: row._count.teams,
    seasonId: row.ageCategoryCutoff.seasonId,
    seasonName: row.ageCategoryCutoff.season.name,
    ageCategoryId: row.ageCategoryCutoff.ageCategoryId,
    minBirthDate: row.ageCategoryCutoff.minBirthDate,
    summary: toEditionSummary(row),
  };
}

function isLeagueHeadCoachRow(row: MyRosterRow, seasonId: number): boolean {
  return row.role === "COACH" && row.isHeadCoach && row.seasonId === seasonId;
}

/**
 * Loads the caller's ACTIVE league-roster rows in one query. Only the
 * league-season membership is considered (not `actor.memberTeamIds`, which
 * only covers the currently active season).
 */
export async function loadMyRosterRows(
  userId: number | null,
  filter: { leagueTeamIds?: number[]; leagueEditionIds?: number[] },
): Promise<MyRosterRow[]> {
  if (userId === null) return [];
  const rows = await prisma.leagueTeamMember.findMany({
    where: {
      status: "ACTIVE",
      teamSeasonMember: { userId, status: "ACTIVE" },
      leagueTeam: {
        status: "ACTIVE",
        team: { status: { not: "DELETED" } },
        ...(filter.leagueTeamIds ? { id: { in: filter.leagueTeamIds } } : {}),
        ...(filter.leagueEditionIds
          ? { leagueEditionId: { in: filter.leagueEditionIds } }
          : {}),
      },
    },
    select: {
      leagueTeamId: true,
      leagueTeam: { select: { leagueEditionId: true } },
      teamSeasonMember: {
        select: { id: true, role: true, isHeadCoach: true, seasonId: true },
      },
    },
  });
  return rows.map((r) => ({
    leagueEditionId: r.leagueTeam.leagueEditionId,
    leagueTeamId: r.leagueTeamId,
    teamSeasonMemberId: r.teamSeasonMember.id,
    role: r.teamSeasonMember.role,
    isHeadCoach: r.teamSeasonMember.isHeadCoach,
    seasonId: r.teamSeasonMember.seasonId,
  }));
}

/** Pure: derives access from already-loaded facts. */
export function buildAccess(
  actor: Actor,
  organizationId: number,
  rowsForTeam: MyRosterRow[],
  leagueSeasonId: number,
): LeagueTeamAccess {
  if (actor.isAdmin)
    return { rosterRole: "ADMIN", ownTeamSeasonMemberId: null };
  if (actor.userId === null)
    return { rosterRole: null, ownTeamSeasonMemberId: null };
  const own = rowsForTeam.find((r) => isLeagueHeadCoachRow(r, leagueSeasonId));
  if (actor.managedOrgIds.has(organizationId))
    return {
      rosterRole: "MANAGER",
      ownTeamSeasonMemberId: own?.teamSeasonMemberId ?? null,
    };
  if (own)
    return { rosterRole: "HEAD_COACH", ownTeamSeasonMemberId: own.teamSeasonMemberId };
  // Any other roster row (coach / player) on this team: view-only member.
  const memberRow = rowsForTeam.find((r) => r.seasonId === leagueSeasonId);
  if (memberRow)
    return {
      rosterRole: "MEMBER",
      ownTeamSeasonMemberId: memberRow.teamSeasonMemberId,
    };
  return { rosterRole: null, ownTeamSeasonMemberId: null };
}

/** Pure: roles the caller has on one league team, ordered MANAGER..PLAYER. */
export function rolesForTeam(
  actor: Actor,
  organizationId: number,
  rowsForTeam: MyRosterRow[],
): LeagueRole[] {
  const roles = new Set<LeagueRole>();
  if (actor.managedOrgIds.has(organizationId)) roles.add("MANAGER");
  for (const row of rowsForTeam) {
    roles.add(row.role === "COACH" && row.isHeadCoach ? "HEAD_COACH" : row.role);
  }
  return sortRoles(roles);
}

export function sortRoles(roles: Iterable<LeagueRole>): LeagueRole[] {
  const set = new Set(roles);
  return LEAGUE_ROLE_ORDER.filter((r) => set.has(r));
}

/**
 * Single league team. Admin, guest, and manager need no query (a manager's
 * own row is only used for HEAD_COACH rows, which managers never have);
 * everybody else costs exactly one query via the pure buildAccess.
 */
export async function resolveLeagueTeamAccess(
  actor: Actor,
  leagueTeam: { id: number; team: { organizationId: number } },
  leagueEdition: { seasonId: number },
): Promise<LeagueTeamAccess> {
  if (actor.isAdmin)
    return { rosterRole: "ADMIN", ownTeamSeasonMemberId: null };
  if (actor.userId === null)
    return { rosterRole: null, ownTeamSeasonMemberId: null };
  if (actor.managedOrgIds.has(leagueTeam.team.organizationId))
    return { rosterRole: "MANAGER", ownTeamSeasonMemberId: null };
  const rows = await loadMyRosterRows(actor.userId, {
    leagueTeamIds: [leagueTeam.id],
  });
  return buildAccess(
    actor,
    leagueTeam.team.organizationId,
    rows,
    leagueEdition.seasonId,
  );
}

/** Batch variant for lists: one query regardless of the number of teams. */
export async function resolveAccessMap(
  actor: Actor,
  leagueEdition: { seasonId: number },
  leagueTeams: { id: number; organizationId: number }[],
): Promise<Map<number, LeagueTeamAccess>> {
  const rows =
    actor.isAdmin || actor.userId === null || leagueTeams.length === 0
      ? []
      : await loadMyRosterRows(actor.userId, {
          leagueTeamIds: leagueTeams.map((t) => t.id),
        });
  const byTeam = groupRowsByTeam(rows);
  const out = new Map<number, LeagueTeamAccess>();
  for (const lt of leagueTeams) {
    out.set(
      lt.id,
      buildAccess(actor, lt.organizationId, byTeam.get(lt.id) ?? [], leagueEdition.seasonId),
    );
  }
  return out;
}

export function groupRowsByTeam(rows: MyRosterRow[]): Map<number, MyRosterRow[]> {
  const byTeam = new Map<number, MyRosterRow[]>();
  for (const row of rows) {
    const list = byTeam.get(row.leagueTeamId);
    if (list) list.push(row);
    else byTeam.set(row.leagueTeamId, [row]);
  }
  return byTeam;
}

/** Loads one ACTIVE league team of the given edition (or 404). */
export async function loadLeagueTeam(
  leagueEdition: LeagueEditionContext,
  leagueTeamId: number,
) {
  const leagueTeam = await prisma.leagueTeam.findFirst({
    where: { id: leagueTeamId, leagueEditionId: leagueEdition.id, status: "ACTIVE" },
    include: { team: { select: { id: true, organizationId: true } } },
  });
  if (!leagueTeam)
    throw new AppError(404, messages.error.leagueTeam.notFound);
  return leagueTeam;
}
