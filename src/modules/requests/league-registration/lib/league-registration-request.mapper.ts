import prisma from "../../../../config/db.config.ts";
import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import {
  editionSummarySelect,
  toEditionSummary,
} from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { canCancelLeagueRegistrationRequest } from "../league-registration-requests.policy.ts";
import {
  buildApproveLock,
  buildRegistrationIssues,
  buildRejectLock,
} from "./league-registration-request.advisories.ts";
import {
  countEligiblePlayersForCutoff,
  evaluateApproveRequest,
  evaluateRegistrationIssues,
  evaluateRejectRequest,
} from "./league-registration-request.rules.ts";

const baseUrl = process.env.BASE_URL;

export const leagueRegistrationRequestInclude = {
  leagueEdition: {
    select: {
      ...editionSummarySelect,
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
  const seasonIds = [
    ...new Set(rows.map((r) => r.leagueEdition.ageCategoryCutoff.seasonId)),
  ];
  const editionIds = [...new Set(rows.map((r) => r.leagueEditionId))];

  const [seasonMembers, activeLeagueTeams] = await Promise.all([
    prisma.teamSeasonMember.findMany({
      where: {
        teamId: { in: teamIds },
        seasonId: { in: seasonIds },
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
      select: {
        teamId: true,
        seasonId: true,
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
  const membersByTeamSeason = new Map<
    string,
    { role: string; birthDate: Date | null }[]
  >();
  for (const m of seasonMembers) {
    const key = `${m.teamId}:${m.seasonId}`;
    const list = membersByTeamSeason.get(key) ?? [];
    list.push({ role: m.role, birthDate: m.user.birthDate });
    membersByTeamSeason.set(key, list);
  }

  for (const row of rows) {
    const seasonId = row.leagueEdition.ageCategoryCutoff.seasonId;
    const minBirthDate = row.leagueEdition.ageCategoryCutoff.minBirthDate;
    const members =
      membersByTeamSeason.get(`${row.teamId}:${seasonId}`) ?? [];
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

  const approveCode = evaluateApproveRequest({
    requestStatus: row.status,
    editionStatus: row.leagueEdition.status,
    activeTeamsCount: teamsCount,
    maxTeams,
    teamStatus: row.team.status,
    organizationStatus: row.organization.status,
    seasonRosterCount: snapshot.activeMembersCount,
    alreadyActiveInEdition: snapshot.alreadyActiveInEdition,
  });

  const rejectCode = evaluateRejectRequest(row.status);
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
    approveLock: buildApproveLock(approveCode),
    rejectLock: buildRejectLock(rejectCode),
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

  return {
    itemType: "LEAGUE_REGISTRATION" as const,
    id: row.id,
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
    can: {
      cancel: canCancelLeagueRegistrationRequest(actor, row),
    },
  };
}
