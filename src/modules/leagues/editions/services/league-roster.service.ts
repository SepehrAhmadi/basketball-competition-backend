import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import {
  memberInclude,
  memberOrderBy,
  teamSeasonMemberOrderBy,
  toLeagueTeamMemberRow,
  toPublicMemberItem,
} from "../lib/league-edition.mapper.ts";
import {
  buildCandidateFilters,
  candidateInclude,
  mapPublicCandidate,
  paginateSelectedFirst,
  type CandidatesQuery,
} from "../lib/league-edition.candidates.ts";
import {
  assertPlayersEligible,
  loadAddableRows,
  persistRosterRows,
} from "../lib/league-edition.roster-writes.ts";
import {
  loadLeagueEditionContext,
  loadLeagueTeam,
  resolveLeagueTeamAccess,
} from "../lib/league-edition.access.ts";
import type {
  LeagueEditionContext,
  LeagueTeamAccess,
} from "../lib/league-edition.types.ts";
import { findPlayerUserIdsInOtherTeams } from "../lib/league-edition.players.ts";
import {
  evaluateRosterEdit,
  leagueTeamPolicy,
  lockReasonMessage,
  rosterRowPolicy,
  throwDenial,
} from "../league-editions.policy.ts";

/** Identity → status → window, using the role-specific rule. */
function assertRosterEditable(access: LeagueTeamAccess, leagueEdition: LeagueEditionContext) {
  const result = evaluateRosterEdit(access, leagueEdition);
  if (!result.allowed) throwDenial(result.reason);
}

export interface MembersQuery {
  page: number;
  pageSize: number;
  role?: "COACH" | "PLAYER";
}

export async function fetchMembersPage(
  leagueEditionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
  options?: { allowInactive?: boolean },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  const where: Prisma.LeagueTeamMemberWhereInput = {
    leagueTeamId,
    status: "ACTIVE",
  };
  if (query.role) where.teamSeasonMember = { role: query.role };

  const [items, total] = await prisma.$transaction([
    prisma.leagueTeamMember.findMany({
      where,
      orderBy: memberOrderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: memberInclude,
    }),
    prisma.leagueTeamMember.count({ where }),
  ]);

  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  return { leagueEdition, items, total, access };
}

async function listMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
) {
  const { leagueEdition, items, total, access } = await fetchMembersPage(
    leagueEditionId,
    leagueTeamId,
    query,
    actor,
  );
  const rows = items.map((row) =>
    toPublicMemberItem(toLeagueTeamMemberRow(row)),
  );
  const can = leagueTeamPolicy(leagueEdition, access);
  return { items: rows, total, page: query.page, pageSize: query.pageSize, can };
}

export async function fetchCandidatesPage(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
  options?: { allowInactive?: boolean },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  if (access.rosterRole === null)
    throw new AppError(403, messages.error.leagueEdition.notAuthorized);

  const { where, selectedFilter, unselectedFilter } = buildCandidateFilters(
    leagueTeam.team.id,
    leagueEdition.seasonId,
    leagueTeamId,
    query,
  );

  const [total, selectedCount] = await prisma.$transaction([
    prisma.teamSeasonMember.count({ where }),
    prisma.teamSeasonMember.count({ where: { ...where, ...selectedFilter } }),
  ]);

  // Two-phase paging over the virtual list `selected ++ unselected`.
  const skip = (query.page - 1) * query.pageSize;
  const { aSkip, aTake, bSkip, bTake } = paginateSelectedFirst(
    skip,
    query.pageSize,
    selectedCount,
  );

  const [partA, partB] = await Promise.all([
    aTake > 0
      ? prisma.teamSeasonMember.findMany({
          where: { ...where, ...selectedFilter },
          orderBy: teamSeasonMemberOrderBy,
          skip: aSkip,
          take: aTake,
          include: {
            ...candidateInclude,
            leagueMemberships: {
              where: { leagueTeamId, status: "ACTIVE" },
              select: { id: true },
            },
          },
        })
      : Promise.resolve([]),
    bTake > 0
      ? prisma.teamSeasonMember.findMany({
          where: { ...where, ...unselectedFilter },
          orderBy: teamSeasonMemberOrderBy,
          skip: bSkip,
          take: bTake,
          include: {
            ...candidateInclude,
            leagueMemberships: {
              where: { leagueTeamId, status: "ACTIVE" },
              select: { id: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  const members = [...partA, ...partB];

  const playerUserIds = members
    .filter((m) => m.role === "PLAYER")
    .map((m) => m.userId);
  const otherUserIds = await findPlayerUserIdsInOtherTeams(
    leagueEditionId,
    leagueTeamId,
    playerUserIds,
  );

  return { leagueEdition, access, members, total, otherUserIds };
}

async function listCandidates(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
) {
  const { leagueEdition, access, members, total, otherUserIds } =
    await fetchCandidatesPage(leagueEditionId, leagueTeamId, query, actor);
  const items = members.map((m) =>
    mapPublicCandidate(m, leagueEdition, access, otherUserIds),
  );
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export async function persistAddedMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  teamSeasonMemberIds: number[],
  actor: Actor,
  options?: { allowInactive?: boolean },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  assertRosterEditable(access, leagueEdition);

  const ids = [...new Set(teamSeasonMemberIds)];
  const rows = await loadAddableRows(
    ids,
    leagueTeam.team.id,
    leagueEdition.seasonId,
    access,
    leagueEdition,
  );
  await assertPlayersEligible(
    rows,
    leagueEditionId,
    leagueTeamId,
    leagueEdition.minBirthDate,
  );

  try {
    return await persistRosterRows(leagueTeamId, ids);
  } catch (err: unknown) {
    if (err instanceof AppError) throw err;
    if ((err as { code?: string })?.code === "P2002")
      throw new AppError(409, messages.error.leagueRoster.alreadyInRoster);
    throw err;
  }
}

async function addMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  teamSeasonMemberIds: number[],
  actor: Actor,
) {
  const created = await persistAddedMembers(
    leagueEditionId,
    leagueTeamId,
    teamSeasonMemberIds,
    actor,
  );
  return created.map((r) => toPublicMemberItem(toLeagueTeamMemberRow(r)));
}

async function removeMember(
  leagueEditionId: number,
  leagueTeamId: number,
  memberId: number,
  actor: Actor,
  options?: { allowInactive?: boolean },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  assertRosterEditable(access, leagueEdition);

  const row = await prisma.leagueTeamMember.findFirst({
    where: { id: memberId, leagueTeamId, status: "ACTIVE" },
    include: {
      teamSeasonMember: { select: { id: true, role: true, isHeadCoach: true } },
    },
  });
  if (!row) throw new AppError(404, messages.error.leagueRoster.notFound);

  const decision = rosterRowPolicy(access, leagueEdition, {
    teamSeasonMemberId: row.teamSeasonMember.id,
    isHeadCoach: row.teamSeasonMember.isHeadCoach,
  });
  if (!decision.canToggle)
    throw new AppError(403, lockReasonMessage(decision.lockReason));

  if (leagueEdition.status === "ACTIVE" && row.teamSeasonMember.role === "PLAYER") {
    const remainingPlayers = await prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        id: { not: memberId },
        teamSeasonMember: { role: "PLAYER" },
      },
    });
    if (remainingPlayers === 0)
      throw new AppError(409, messages.error.leagueEdition.teamWithoutPlayers);
  }

  await prisma.leagueTeamMember.update({
    where: { id: memberId },
    data: { status: "DELETED" },
  });
}

export default {
  listMembers,
  listCandidates,
  addMembers,
  removeMember,
};
