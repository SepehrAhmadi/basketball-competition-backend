import prisma from "../../../../../config/db.config.ts";
import AppError from "../../../../../utils/appError.ts";
import { messages } from "../../../../../language/message.ts";
import type { Actor } from "../../../../../authz/actor.ts";
import { runReadCommittedTransaction } from "../../../../../shared/transaction.ts";
import { loadLeagueEditionContext } from "../../lib/league-edition.access.ts";
import { lockLeagueEdition } from "../../lib/league-edition.locks.ts";
import { createOrReactivateLeagueTeamInTx } from "../../lib/league-team.writes.ts";
import {
  toAdminMemberItem,
  toLeagueTeamListItem,
  toLeagueTeamMemberRow,
} from "../../lib/league-edition.mapper.ts";
import {
  mapAdminCandidate,
  type CandidatesQuery,
} from "../../lib/league-edition.candidates.ts";
import {
  buildDenialLock,
  buildRosterCapacityLock,
  buildTeamRosterIssues,
} from "../../lib/league-edition.advisories.ts";
import { evaluateRosterPlayerLimit } from "../../lib/league-edition.rules.ts";
import {
  evaluateAdminInviteEdition,
  evaluateRosterEdit,
  evaluateUnregister,
  throwDenial,
} from "../../league-editions.policy.ts";
import {
  fetchLeagueTeamsPage,
  type LeagueTeamsQuery,
} from "../../services/league-teams.service.ts";
import {
  fetchCandidatesPage,
  fetchMembersPage,
  persistAddedMembers,
  type MembersQuery,
} from "../../services/league-roster.service.ts";
import { expireStaleLeagueRegistrationRequests } from "../../../../requests/league-registration/lib/league-registration-request.lifecycle.ts";
import { buildLeagueRegistrationPendingKey } from "../../../../requests/league-registration/lib/league-registration-request.rules.ts";
import {
  leagueRegistrationRequestInclude,
  loadTeamEligibilitySnapshots,
  toAdminLeagueRegistrationRequestItem,
} from "../../../../requests/league-registration/lib/league-registration-request.mapper.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  organizerWhere,
  type TenantScope,
} from "../../../../../authz/tenant-scope.ts";
import {
  getLeagueTeamLabel,
  getLeagueTeamsStakeholderUserIds,
} from "../../../../notifications/lib/notification.recipients.ts";

async function loadLeagueTeamIdsWithGames(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.leagueTeam.findMany({
    where: {
      id: { in: ids },
      OR: [{ homeGames: { some: {} } }, { awayGames: { some: {} } }],
    },
    select: { id: true },
  });
  return new Set(rows.map((row) => row.id));
}

async function loadPlayerCountsByLeagueTeam(
  ids: number[],
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (ids.length === 0) return result;
  const grouped = await prisma.leagueTeamMember.groupBy({
    by: ["leagueTeamId"],
    where: {
      leagueTeamId: { in: ids },
      status: "ACTIVE",
      role: "PLAYER",
    },
    _count: { _all: true },
  });
  for (const g of grouped) {
    result.set(g.leagueTeamId, g._count._all);
  }
  return result;
}

async function listLeagueTeams(
  leagueEditionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, items, total } = await fetchLeagueTeamsPage(
    leagueEditionId,
    query,
    actor,
    { allowInactive: true, organizerId: organizerIdFromScope(scope) },
  );
  const teamIds = items.map((i) => i.id);
  const [idsWithGames, playerCounts] = await Promise.all([
    loadLeagueTeamIdsWithGames(teamIds),
    loadPlayerCountsByLeagueTeam(teamIds),
  ]);
  const registerDecision = evaluateAdminInviteEdition(leagueEdition);
  const registerLock = buildDenialLock(
    registerDecision.allowed ? null : registerDecision.reason,
  );

  return {
    items: items.map((row) => {
      const decision = evaluateUnregister(
        actor,
        leagueEdition,
        row.team.organization.id,
        { hasGames: idsWithGames.has(row.id) },
      );
      const playersCount = playerCounts.get(row.id) ?? 0;
      return {
        ...toLeagueTeamListItem(row),
        ...(leagueEdition.status === "FINISHED"
          ? { teamStatus: row.team.status }
          : {}),
        playersCount,
        issues: buildTeamRosterIssues(
          playersCount,
          leagueEdition.minPlayersPerTeam,
        ),
        unregisterLock: buildDenialLock(
          decision.allowed ? null : decision.reason,
        ),
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
    registerLock,
  };
}

async function registerOrInviteTeam(
  leagueEditionId: number,
  input: { teamId: number; note?: string },
  actor: Actor,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const organizerId = organizerIdFromScope(scope);
  await expireStaleLeagueRegistrationRequests(new Date(), {
    leagueEditionId,
    ...(organizerId !== undefined
      ? { leagueEdition: { organizerId } }
      : {}),
  });

  const leagueEdition = await loadLeagueEditionContext(
    leagueEditionId,
    actor,
    { allowInactive: true, organizerId },
  );

  const editionCheck = evaluateAdminInviteEdition(leagueEdition);
  if (!editionCheck.allowed) throwDenial(editionCheck.reason);

  const team = await prisma.team.findUnique({
    where: { id: input.teamId },
    include: { organization: { select: { id: true, name: true, status: true } } },
  });
  if (!team || team.status === "DELETED") {
    throw new AppError(404, messages.error.team.notFound);
  }
  if (team.status !== "ACTIVE" || team.organization.status !== "ACTIVE") {
    throw new AppError(400, messages.error.leagueTeam.teamNotActive);
  }

  const teamRosterCount = await prisma.teamMember.count({
    where: {
      teamId: input.teamId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
  });
  if (teamRosterCount === 0) {
    throw new AppError(400, messages.error.leagueTeam.noSeasonRoster);
  }

  const isCallerOrgManager =
    actor.userId !== null
      ? Boolean(
          await prisma.organizationManager.findUnique({
            where: {
              organizationId_userId: {
                organizationId: team.organizationId,
                userId: actor.userId,
              },
            },
            select: { id: true },
          }),
        )
      : false;

  // Smart shortcut: if the admin is also a manager of this team's organization,
  // register directly without forcing a self-invite.
  if (isCallerOrgManager) {
    try {
      const { freshContext, row } = await runReadCommittedTransaction(
        async (tx) => {
          await lockLeagueEdition(tx, leagueEditionId);

          const [freshEdition, activeTeamsCount] = await Promise.all([
            tx.leagueEdition.findFirst({
              where: { id: leagueEditionId, ...organizerWhere(scope) },
              select: {
                id: true,
                status: true,
                rosterDeadline: true,
                maxTeams: true,
                registrationMode: true,
              },
            }),
            tx.leagueTeam.count({
              where: {
                leagueEditionId,
                status: "ACTIVE",
                team: { status: { not: "DELETED" } },
              },
            }),
          ]);
          if (!freshEdition) {
            throw new AppError(404, messages.error.leagueEdition.notFound);
          }

          const freshCheck = evaluateAdminInviteEdition({
            status: freshEdition.status,
            rosterDeadline: freshEdition.rosterDeadline,
            maxTeams: freshEdition.maxTeams,
            activeTeamsCount,
          });
          if (!freshCheck.allowed) throwDenial(freshCheck.reason);

          const createdRow = await createOrReactivateLeagueTeamInTx(tx, {
            leagueEditionId,
            teamId: input.teamId,
          });

          // Clear any stale pending request for this exact team/edition
          await tx.leagueRegistrationRequest.updateMany({
            where: {
              leagueEditionId,
              teamId: input.teamId,
              status: "PENDING",
            },
            data: {
              status: "APPROVED",
              pendingKey: null,
              reviewedByUserId: actor.userId,
              reviewedAt: new Date(),
              resultingLeagueTeamId: createdRow.id,
            },
          });

          return {
            freshContext: {
              ...leagueEdition,
              status: freshEdition.status,
              rosterDeadline: freshEdition.rosterDeadline,
              maxTeams: freshEdition.maxTeams,
              registrationMode: freshEdition.registrationMode,
              activeTeamsCount,
            },
            row: createdRow,
          };
        },
      );

      const unregisterDecision = evaluateUnregister(
        actor,
        freshContext,
        team.organizationId,
        { hasGames: false },
      );

      return {
        mode: "DIRECT" as const,
        leagueTeam: {
          ...toLeagueTeamListItem(row),
          playersCount: 0,
          issues: buildTeamRosterIssues(0, freshContext.minPlayersPerTeam),
          unregisterLock: buildDenialLock(
            unregisterDecision.allowed ? null : unregisterDecision.reason,
          ),
        },
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      if (err?.code === "P2002") {
        throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);
      }
      throw err;
    }
  }

  // Otherwise create a consent-first ORGANIZER_INVITE for the club's managers.
  const activeManagerCount = await prisma.organizationManager.count({
    where: {
      organizationId: team.organizationId,
      user: { status: "ACTIVE" },
    },
  });
  if (activeManagerCount === 0) {
    throw new AppError(
      400,
      messages.error.leagueRegistrationRequest.organizationHasNoManager,
    );
  }

  const existingLeagueTeam = await prisma.leagueTeam.findUnique({
    where: {
      leagueEditionId_teamId: {
        leagueEditionId,
        teamId: input.teamId,
      },
    },
    select: { status: true },
  });
  if (existingLeagueTeam?.status === "ACTIVE") {
    throw new AppError(409, messages.error.leagueTeam.alreadyRegistered);
  }

  const pendingKey = buildLeagueRegistrationPendingKey(
    leagueEditionId,
    input.teamId,
  );
  const existingPending = await prisma.leagueRegistrationRequest.findUnique({
    where: { pendingKey },
    select: { id: true, direction: true },
  });
  if (existingPending) {
    throw new AppError(
      409,
      existingPending.direction === "CLUB_REQUEST"
        ? messages.error.leagueRegistrationRequest.clubRequestAlreadyPending
        : messages.error.leagueRegistrationRequest.inviteAlreadyPending,
    );
  }

  try {
    const created = await prisma.leagueRegistrationRequest.create({
      data: {
        leagueEditionId,
        teamId: input.teamId,
        organizationId: team.organizationId,
        requestedByUserId: actor.userId!,
        direction: "ORGANIZER_INVITE",
        status: "PENDING",
        note: input.note?.trim() || null,
        pendingKey,
      },
      include: leagueRegistrationRequestInclude,
    });

    const snapshots = await loadTeamEligibilitySnapshots([created]);
    const request = toAdminLeagueRegistrationRequestItem(
      created,
      snapshots.get(created.id)!,
    );

    return {
      mode: "REQUEST" as const,
      request,
      notifyMeta: {
        requestId: created.id,
        editionId: leagueEditionId,
        seriesId: leagueEdition.series.id,
        teamId: team.id,
        organizationId: team.organizationId,
        teamName: created.team.name,
        leagueName: created.leagueEdition.series.name,
      },
    };
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === "P2002") {
      throw new AppError(
        409,
        messages.error.leagueRegistrationRequest.duplicatePending,
      );
    }
    throw err;
  }
}

async function listMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, items, total, playersCount, access } =
    await fetchMembersPage(leagueEditionId, leagueTeamId, query, actor, {
      allowInactive: true,
      organizerId: organizerIdFromScope(scope),
    });
  const rows = items.map((row) =>
    toAdminMemberItem(toLeagueTeamMemberRow(row)),
  );
  const decision = evaluateRosterEdit(access, leagueEdition);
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
    rosterLock: buildDenialLock(decision.allowed ? null : decision.reason),
  };
}

async function listCandidates(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition, access, members, total, otherUserIds, playersCount } =
    await fetchCandidatesPage(leagueEditionId, leagueTeamId, query, actor, {
      allowInactive: true,
      organizerId: organizerIdFromScope(scope),
    });
  const items = members.map((m) =>
    mapAdminCandidate(m, leagueEdition, otherUserIds),
  );
  const decision = evaluateRosterEdit(access, leagueEdition);
  const rosterFull = !evaluateRosterPlayerLimit({
    currentPlayers: playersCount,
    addingPlayers: 1,
    maxPlayersPerTeam: leagueEdition.maxPlayersPerTeam,
  }).allowed;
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
    rosterLock: buildDenialLock(decision.allowed ? null : decision.reason),
  };
}

async function addMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  teamMemberIds: number[],
  actor: Actor,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const created = await persistAddedMembers(
    leagueEditionId,
    leagueTeamId,
    teamMemberIds,
    actor,
    { allowInactive: true, organizerId: organizerIdFromScope(scope) },
  );
  return created.map((r) => toAdminMemberItem(toLeagueTeamMemberRow(r)));
}

// Verifies edition + leagueTeam ownership strictly within `scope` before
// returning notification metadata so callers cannot read another tenant's data.
async function loadUnregisterNotificationContext(
  leagueEditionId: number,
  leagueTeamId: number,
  actor: Actor,
  scope: TenantScope,
) {
  const organizerId = organizerIdFromScope(scope);
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor, {
    allowInactive: true,
    organizerId,
  });
  const owned = await prisma.leagueTeam.findFirst({
    where: {
      id: leagueTeamId,
      leagueEditionId: leagueEdition.id,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (!owned) {
    throw new AppError(404, messages.error.leagueTeam.notFound);
  }
  const [stakeholderUserIds, label] = await Promise.all([
    getLeagueTeamsStakeholderUserIds([leagueTeamId]),
    getLeagueTeamLabel(leagueTeamId),
  ]);
  return { stakeholderUserIds, label };
}

// Verifies edition + leagueTeam + member ownership strictly within `scope`
// before reading notification metadata.
async function loadRemoveMemberNotificationContext(
  leagueEditionId: number,
  leagueTeamId: number,
  memberId: number,
  actor: Actor,
  scope: TenantScope,
) {
  const organizerId = organizerIdFromScope(scope);
  const leagueEdition = await loadLeagueEditionContext(leagueEditionId, actor, {
    allowInactive: true,
    organizerId,
  });
  const member = await prisma.leagueTeamMember.findFirst({
    where: {
      id: memberId,
      leagueTeamId,
      status: "ACTIVE",
      leagueTeam: { leagueEditionId: leagueEdition.id, status: "ACTIVE" },
    },
    select: { userId: true },
  });
  if (!member) {
    throw new AppError(404, messages.error.leagueRoster.notFound);
  }
  const label = await getLeagueTeamLabel(leagueTeamId);
  return { userId: member.userId, label };
}

export default {
  listLeagueTeams,
  registerOrInviteTeam,
  listMembers,
  listCandidates,
  addMembers,
  loadUnregisterNotificationContext,
  loadRemoveMemberNotificationContext,
};
