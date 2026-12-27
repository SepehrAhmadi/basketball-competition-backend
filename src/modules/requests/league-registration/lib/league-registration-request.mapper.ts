import prisma from "../../../../config/db.config.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import {
  editionSummarySelect,
  toEditionSummary,
} from "../../../leagues/editions/lib/league-edition.mapper.ts";
import {
  canAcceptLeagueInvite,
  canCancelLeagueRegistrationRequest,
  canRejectLeagueInvite,
} from "../league-registration-requests.policy.ts";
import {
  buildApproveLock,
  buildCancelLock,
  buildDirectionNotReviewableLock,
  buildRegistrationIssues,
  buildRejectLock,
} from "./league-registration-request.advisories.ts";
import {
  countEligiblePlayersForCutoff,
  evaluateAdminCancelInvite,
  evaluateApproveRequest,
  evaluateRegistrationIssues,
  evaluateRejectRequest,
} from "./league-registration-request.rules.ts";

const baseUrl = process.env.BASE_URL;

export const leagueRegistrationRequestInclude = {
  leagueEdition: {
    select: {
      ...editionSummarySelect,
      rosterDeadline: true,
      ageCategoryCutoff: {
        select: {
          ...editionSummarySelect.ageCategoryCutoff.select,
          seasonId: true,
          ageCategoryId: true,
          minBirthDate: true,
        },
      },
      _count: {
        select: {
          teams: {
            where: { status: "ACTIVE", team: { status: { not: "DELETED" } } },
          },
        },
      },
    },
  },
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      ageCategoryId: true,
      ageCategory: { select: { id: true, name: true } },
    },
  },
  organization: {
    select: { id: true, name: true, logoUrl: true, status: true },
  },
  requestedBy: {
    select: { id: true, fullName: true, avatarUrl: true, phone: true },
  },
  reviewedBy: {
    select: { id: true, fullName: true },
  },
} satisfies Prisma.LeagueRegistrationRequestInclude;

export type LeagueRegistrationRequestRow =
  Prisma.LeagueRegistrationRequestGetPayload<{
    include: typeof leagueRegistrationRequestInclude;
  }>;

export interface TeamEligibilitySnapshot {
  activeMembersCount: number;
  eligiblePlayersCount: number;
  alreadyActiveInEdition: boolean;
}

export async function loadTeamEligibilitySnapshots(
  rows: readonly LeagueRegistrationRequestRow[],
): Promise<Map<number, TeamEligibilitySnapshot>> {
  const result = new Map<number, TeamEligibilitySnapshot>();
  if (rows.length === 0) return result;

  const teamIds = [...new Set(rows.map((r) => r.teamId))];
  const editionIds = [...new Set(rows.map((r) => r.leagueEditionId))];

  const [teamMembers, activeLeagueTeams] = await Promise.all([
    prisma.teamMember.findMany({
      where: {
        teamId: { in: teamIds },
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
      select: {
        teamId: true,
        role: true,
        user: { select: { birthDate: true } },
      },
    }),
    prisma.leagueTeam.findMany({
      where: {
        leagueEditionId: { in: editionIds },
        teamId: { in: teamIds },
        status: "ACTIVE",
      },
      select: { leagueEditionId: true, teamId: true },
    }),
  ]);

  const activeSet = new Set(
    activeLeagueTeams.map((lt) => `${lt.leagueEditionId}:${lt.teamId}`),
  );
  const membersByTeam = new Map<
    number,
    { role: string; birthDate: Date | null }[]
  >();
  for (const m of teamMembers) {
    const list = membersByTeam.get(m.teamId) ?? [];
    list.push({ role: m.role, birthDate: m.user.birthDate });
    membersByTeam.set(m.teamId, list);
  }

  for (const row of rows) {
    const minBirthDate = row.leagueEdition.ageCategoryCutoff.minBirthDate;
    const members = membersByTeam.get(row.teamId) ?? [];
    const playerBirthDates = members
      .filter((m) => m.role === "PLAYER")
      .map((m) => m.birthDate);
    result.set(row.id, {
      activeMembersCount: members.length,
      eligiblePlayersCount: countEligiblePlayersForCutoff(
        playerBirthDates,
        minBirthDate,
      ),
      alreadyActiveInEdition: activeSet.has(
        `${row.leagueEditionId}:${row.teamId}`,
      ),
    });
  }

  return result;
}

export function toAdminLeagueRegistrationRequestItem(
  row: LeagueRegistrationRequestRow,
  snapshot: TeamEligibilitySnapshot,
) {
  const teamsCount = row.leagueEdition._count.teams;
  const maxTeams = row.leagueEdition.maxTeams;

  const isClubRequest = row.direction === "CLUB_REQUEST";

  const approveLock = isClubRequest
    ? buildApproveLock(
        evaluateApproveRequest({
          requestStatus: row.status,
          editionStatus: row.leagueEdition.status,
          rosterDeadline: row.leagueEdition.rosterDeadline,
          activeTeamsCount: teamsCount,
          maxTeams,
          teamStatus: row.team.status,
          organizationStatus: row.organization.status,
          seasonRosterCount: snapshot.activeMembersCount,
          alreadyActiveInEdition: snapshot.alreadyActiveInEdition,
        }),
      )
    : buildDirectionNotReviewableLock();

  const rejectLock = isClubRequest
    ? buildRejectLock(evaluateRejectRequest(row.status))
    : buildDirectionNotReviewableLock();

  const cancelLock = buildCancelLock(
    evaluateAdminCancelInvite(row.status, row.direction),
  );

  const issueDescriptors = evaluateRegistrationIssues({
    teamAgeCategoryId: row.team.ageCategoryId,
    teamAgeCategoryName: row.team.ageCategory?.name ?? null,
    editionAgeCategoryId: row.leagueEdition.ageCategoryCutoff.ageCategoryId,
    editionAgeCategoryName:
      row.leagueEdition.ageCategoryCutoff.ageCategory.name,
    eligiblePlayersCount: snapshot.eligiblePlayersCount,
  });

  return {
    id: row.id,
    direction: row.direction,
    status: row.status,
    note: row.note,
    responseNote: row.responseNote,
    resultingLeagueTeamId: row.resultingLeagueTeamId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    edition: {
      ...toEditionSummary(row.leagueEdition),
      teamsCount,
      remainingSlots:
        maxTeams === null ? null : Math.max(0, maxTeams - teamsCount),
    },
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, baseUrl),
      status: row.team.status,
      ageCategory: row.team.ageCategory,
    },
    organization: {
      id: row.organization.id,
      name: row.organization.name,
      logoUrl: getPublicFileUrl(row.organization.logoUrl, baseUrl),
      status: row.organization.status,
    },
    requestedBy: {
      id: row.requestedBy.id,
      fullName: row.requestedBy.fullName,
      phone: row.requestedBy.phone,
      avatarUrl: getPublicFileUrl(row.requestedBy.avatarUrl, baseUrl),
    },
    reviewedBy: row.reviewedBy
      ? { id: row.reviewedBy.id, fullName: row.reviewedBy.fullName }
      : null,
    activeMembersCount: snapshot.activeMembersCount,
    eligiblePlayersCount: snapshot.eligiblePlayersCount,
    approveLock,
    rejectLock,
    cancelLock,
    issues: buildRegistrationIssues(issueDescriptors),
  };
}

export function toUserLeagueRegistrationRequestItem(
  row: LeagueRegistrationRequestRow,
  actor: Actor,
  snapshot?: TeamEligibilitySnapshot,
) {
  const teamsCount = row.leagueEdition._count.teams;
  const maxTeams = row.leagueEdition.maxTeams;
  const issueDescriptors = snapshot
    ? evaluateRegistrationIssues({
        teamAgeCategoryId: row.team.ageCategoryId,
        teamAgeCategoryName: row.team.ageCategory?.name ?? null,
        editionAgeCategoryId: row.leagueEdition.ageCategoryCutoff.ageCategoryId,
        editionAgeCategoryName:
          row.leagueEdition.ageCategoryCutoff.ageCategory.name,
        eligiblePlayersCount: snapshot.eligiblePlayersCount,
      })
    : [];

  const canAccept = canAcceptLeagueInvite(actor, row);
  const canReject = canRejectLeagueInvite(actor, row);
  const canCancel = canCancelLeagueRegistrationRequest(actor, row);

  const acceptLock =
    canAccept && snapshot
      ? buildApproveLock(
          evaluateApproveRequest({
            requestStatus: row.status,
            editionStatus: row.leagueEdition.status,
            rosterDeadline: row.leagueEdition.rosterDeadline,
            activeTeamsCount: teamsCount,
            maxTeams,
            teamStatus: row.team.status,
            organizationStatus: row.organization.status,
            seasonRosterCount: snapshot.activeMembersCount,
            alreadyActiveInEdition: snapshot.alreadyActiveInEdition,
          }),
        )
      : null;

  return {
    itemType: "LEAGUE_REGISTRATION" as const,
    id: row.id,
    direction: row.direction,
    status: row.status,
    note: row.note,
    responseNote: row.responseNote,
    resultingLeagueTeamId: row.resultingLeagueTeamId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    edition: {
      ...toEditionSummary(row.leagueEdition),
      teamsCount,
      remainingSlots:
        maxTeams === null ? null : Math.max(0, maxTeams - teamsCount),
    },
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, baseUrl),
      ageCategory: row.team.ageCategory,
    },
    organization: {
      id: row.organization.id,
      name: row.organization.name,
      logoUrl: getPublicFileUrl(row.organization.logoUrl, baseUrl),
    },
    requestedBy: {
      id: row.requestedBy.id,
      fullName: row.requestedBy.fullName,
      avatarUrl: getPublicFileUrl(row.requestedBy.avatarUrl, baseUrl),
    },
    reviewedBy: row.reviewedBy
      ? { id: row.reviewedBy.id, fullName: row.reviewedBy.fullName }
      : null,
    issues: buildRegistrationIssues(issueDescriptors),
    acceptLock,
    can: {
      accept: canAccept,
      reject: canReject,
      cancel: canCancel,
    },
  };
}
