import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import {
  memberInclude,
  memberOrderBy,
  teamMemberOrderBy,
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
  persistRosterRowsInTx,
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
  effectiveMinPlayersPerTeam,
  evaluateRosterPlayerLimit,
} from "../lib/league-edition.rules.ts";
import {
  buildRosterCapacityLock,
  buildTeamRosterIssues,
} from "../lib/league-edition.advisories.ts";
import { lockLeagueTeams } from "../lib/league-edition.locks.ts";
import { runReadCommittedTransaction } from "../../../../shared/transaction.ts";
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
  options?: { allowInactive?: boolean; organizerId?: number },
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
  if (query.role) where.role = query.role;

  const [items, total, playersCount] = await prisma.$transaction([
    prisma.leagueTeamMember.findMany({
      where,
      orderBy: memberOrderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: memberInclude,
    }),
    prisma.leagueTeamMember.count({ where }),
    prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        role: "PLAYER",
      },
    }),
  ]);

  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  return { leagueEdition, items, total, playersCount, access };
}

async function listMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
) {
  const { leagueEdition, items, total, playersCount, access } =
    await fetchMembersPage(leagueEditionId, leagueTeamId, query, actor);
  const rows = items.map((row) =>
    toPublicMemberItem(toLeagueTeamMemberRow(row)),
  );
  const can = leagueTeamPolicy(leagueEdition, access);
  const rosterFull = !evaluateRosterPlayerLimit({
    currentPlayers: playersCount,
    addingPlayers: 1,
    maxPlayersPerTeam: leagueEdition.maxPlayersPerTeam,
  }).allowed;
  return {
    items: rows,
    total,
    page: query.page,
    pageSize: query.pageSize,
    playersCount,
    minPlayersPerTeam: leagueEdition.minPlayersPerTeam,
    maxPlayersPerTeam: leagueEdition.maxPlayersPerTeam,
    issues: buildTeamRosterIssues(playersCount, leagueEdition.minPlayersPerTeam),
    addPlayersLock: buildRosterCapacityLock(rosterFull),
    can,
  };
}

export async function fetchCandidatesPage(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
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
    leagueTeamId,
    query,
  );

  const [total, selectedCount] = await prisma.$transaction([
    prisma.teamMember.count({ where }),
    prisma.teamMember.count({ where: { ...where, ...selectedFilter } }),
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
      ? prisma.teamMember.findMany({
          where: { ...where, ...selectedFilter },
          orderBy: teamMemberOrderBy,
          skip: aSkip,
          take: aTake,
          include: {
            ...candidateInclude,
            leagueMemberships: {
              where: { leagueTeamId, status: "ACTIVE" },
              select: { id: true, jerseyNumber: true, isHeadCoach: true },
            },
          },
        })
      : Promise.resolve([]),
    bTake > 0
      ? prisma.teamMember.findMany({
          where: { ...where, ...unselectedFilter },
          orderBy: teamMemberOrderBy,
          skip: bSkip,
          take: bTake,
          include: {
            ...candidateInclude,
            leagueMemberships: {
              where: { leagueTeamId, status: "ACTIVE" },
              select: { id: true, jerseyNumber: true, isHeadCoach: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);
  const members = [...partA, ...partB];

  const [playerUserIds, currentPlayersCount] = await Promise.all([
    Promise.resolve(
      members.filter((m) => m.role === "PLAYER").map((m) => m.userId),
    ),
    prisma.leagueTeamMember.count({
      where: {
        leagueTeamId,
        status: "ACTIVE",
        role: "PLAYER",
      },
    }),
  ]);
  const otherUserIds = await findPlayerUserIdsInOtherTeams(
    leagueEditionId,
    leagueTeamId,
    playerUserIds,
  );

  return {
    leagueEdition,
    access,
    members,
    total,
    otherUserIds,
    playersCount: currentPlayersCount,
  };
}

async function listCandidates(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
) {
  const { leagueEdition, access, members, total, otherUserIds, playersCount } =
    await fetchCandidatesPage(leagueEditionId, leagueTeamId, query, actor);
  const rosterFull = !evaluateRosterPlayerLimit({
    currentPlayers: playersCount,
    addingPlayers: 1,
    maxPlayersPerTeam: leagueEdition.maxPlayersPerTeam,
  }).allowed;
  const items = members.map((m) =>
    mapPublicCandidate(m, leagueEdition, access, otherUserIds, { rosterFull }),
  );
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    playersCount,
    minPlayersPerTeam: leagueEdition.minPlayersPerTeam,
    maxPlayersPerTeam: leagueEdition.maxPlayersPerTeam,
    issues: buildTeamRosterIssues(playersCount, leagueEdition.minPlayersPerTeam),
    addPlayersLock: buildRosterCapacityLock(rosterFull),
  };
}

export async function persistAddedMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  teamMemberIds: number[],
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
) {
  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    options,
  );
  const leagueTeam = await loadLeagueTeam(leagueEdition, leagueTeamId);
  const access = await resolveLeagueTeamAccess(actor, leagueTeam, leagueEdition);
  assertRosterEditable(access, leagueEdition);

  const ids = [...new Set(teamMemberIds)];
  const rows = await loadAddableRows(
    ids,
    leagueTeam.team.id,
    access,
    leagueEdition,
  );
  await assertPlayersEligible(
    rows,
    leagueEditionId,
    leagueTeamId,
    leagueEdition.minBirthDate,
  );

  const addingPlayersCount = rows.filter((r) => r.role === "PLAYER").length;

  try {
    return await runReadCommittedTransaction(async (tx) => {
      await lockLeagueTeams(tx, [leagueTeamId], leagueEditionId);

      const freshEdition = await tx.leagueEdition.findFirst({
        where: {
          id: leagueEditionId,
          ...(options?.organizerId !== undefined
            ? { organizerId: options.organizerId }
            : {}),
        },
        select: { status: true, rosterDeadline: true, maxPlayersPerTeam: true },
      });
      if (!freshEdition) {
        throw new AppError(404, messages.error.leagueEdition.notFound);
      }

      if (addingPlayersCount > 0) {
        const currentPlayers = await tx.leagueTeamMember.count({
          where: {
            leagueTeamId,
            status: "ACTIVE",
            role: "PLAYER",
          },
        });
        const limitDecision = evaluateRosterPlayerLimit({
          currentPlayers,
          addingPlayers: addingPlayersCount,
          maxPlayersPerTeam: freshEdition.maxPlayersPerTeam,
        });
        if (!limitDecision.allowed) {
          throw new AppError(409, messages.error.leagueRoster.rosterCapacityFull);
        }
      }

      return persistRosterRowsInTx(tx, leagueTeamId, rows);
    });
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
  teamMemberIds: number[],
  actor: Actor,
) {
  const created = await persistAddedMembers(
    leagueEditionId,
    leagueTeamId,
    teamMemberIds,
    actor,
  );
  return created.map((r) => toPublicMemberItem(toLeagueTeamMemberRow(r)));
}

async function removeMember(
  leagueEditionId: number,
  leagueTeamId: number,
  memberId: number,
  actor: Actor,
  options?: { allowInactive?: boolean; organizerId?: number },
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
    select: { id: true, teamMemberId: true, role: true, isHeadCoach: true },
  });
  if (!row) throw new AppError(404, messages.error.leagueRoster.notFound);

  const decision = rosterRowPolicy(access, leagueEdition, {
    teamMemberId: row.teamMemberId,
    isHeadCoach: row.isHeadCoach,
  });
  if (!decision.canToggle)
    throw new AppError(403, lockReasonMessage(decision.lockReason));

  await runReadCommittedTransaction(async (tx) => {
    await lockLeagueTeams(tx, [leagueTeamId], leagueEditionId);

    const freshEdition = await tx.leagueEdition.findFirst({
      where: {
        id: leagueEditionId,
        ...(options?.organizerId !== undefined
          ? { organizerId: options.organizerId }
          : {}),
      },
      select: { status: true, minPlayersPerTeam: true },
    });
    if (!freshEdition) {
      throw new AppError(404, messages.error.leagueEdition.notFound);
    }

    if (freshEdition.status === "ACTIVE" && row.role === "PLAYER") {
      const remainingPlayers = await tx.leagueTeamMember.count({
        where: {
          leagueTeamId,
          status: "ACTIVE",
          id: { not: memberId },
          role: "PLAYER",
        },
      });
      const minPlayers = effectiveMinPlayersPerTeam(
        freshEdition.minPlayersPerTeam,
      );
      if (remainingPlayers < minPlayers) {
        throw new AppError(
          409,
          minPlayers <= 1
            ? messages.error.leagueEdition.teamWithoutPlayers
            : messages.error.leagueRoster.minPlayersRequired,
        );
      }
    }

    await tx.leagueTeamMember.update({
      where: { id: memberId },
      data: { status: "DELETED" },
    });
  });
}

export default {
  listMembers,
  listCandidates,
  addMembers,
  removeMember,
};
