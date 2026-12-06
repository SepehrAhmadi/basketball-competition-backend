import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import { isPlayerAgeEligible } from "./league-edition.rules.ts";
import type { IneligibilityReason } from "./league-edition.rules.ts";
import {
  toAdminCandidateItem,
  toPublicCandidateItem,
  type CandidateBaseExtras,
} from "./league-edition.mapper.ts";
import type { LeagueEditionContext, LeagueTeamAccess } from "./league-edition.types.ts";
import { rosterRowPolicy } from "../league-editions.policy.ts";
import { buildIneligibility, buildToggleLock } from "./league-edition.advisories.ts";

export interface CandidatesQuery {
  page: number;
  pageSize: number;
  role?: "COACH" | "PLAYER";
  search?: string;
}

/** Builds the base candidate filter plus the selected/unselected variants. */
export function buildCandidateFilters(
  teamId: number,
  seasonId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
): {
  where: Prisma.TeamSeasonMemberWhereInput;
  selectedFilter: Prisma.TeamSeasonMemberWhereInput;
  unselectedFilter: Prisma.TeamSeasonMemberWhereInput;
} {
  const search = query.search;
  const where: Prisma.TeamSeasonMemberWhereInput = {
    teamId,
    seasonId,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
  if (query.role) where.role = query.role;
  if (search) {
    where.user = {
      status: "ACTIVE",
      OR: [{ fullName: { contains: search } }, { phone: { contains: search } }],
    };
  }
  return {
    where,
    selectedFilter: {
      leagueMemberships: { some: { leagueTeamId, status: "ACTIVE" } },
    },
    unselectedFilter: {
      leagueMemberships: { none: { leagueTeamId, status: "ACTIVE" } },
    },
  };
}

export const candidateInclude = {
  user: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      phone: true,
      birthDate: true,
    },
  },
  leagueMemberships: {
    where: { status: "ACTIVE" },
    select: { id: true, leagueTeamId: true },
  },
} satisfies Prisma.TeamSeasonMemberInclude;

/**
 * Pure: page boundaries for two-phase paging over the virtual list
 * `selected ++ unselected`. Returns the skip/take for the selected slice
 * (a) and the unselected slice (b).
 */
export function paginateSelectedFirst(
  skip: number,
  take: number,
  selectedCount: number,
): { aSkip: number; aTake: number; bSkip: number; bTake: number } {
  const aTake = skip < selectedCount ? Math.min(take, selectedCount - skip) : 0;
  const bSkip = Math.max(0, skip - selectedCount);
  const bTake = take - aTake;
  return { aSkip: skip, aTake, bSkip, bTake };
}

export type CandidateRow = {
  id: number;
  userId: number;
  role: string;
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  user: {
    fullName: string;
    avatarUrl: string | null;
    phone: string;
    birthDate: Date | null;
  };
  leagueMemberships: { id: number }[];
};

function evaluateCandidateBase(
  m: CandidateRow,
  leagueEdition: LeagueEditionContext,
  otherUserIds: Set<number>,
): CandidateBaseExtras {
  let eligible = true;
  let ineligibilityReason: IneligibilityReason | null = null;
  if (m.role === "PLAYER") {
    const age = isPlayerAgeEligible(m.user.birthDate, leagueEdition.minBirthDate);
    if (!age.ok) {
      eligible = false;
      ineligibilityReason = age.reason;
    } else if (otherUserIds.has(m.userId)) {
      eligible = false;
      ineligibilityReason = "IN_OTHER_TEAM";
    }
  }
  return {
    selected: m.leagueMemberships.length > 0,
    eligible,
    ineligibility: buildIneligibility(ineligibilityReason),
  };
}

/** Maps one candidate row for public/app consumers with toggle permissions. */
export function mapPublicCandidate(
  m: CandidateRow,
  leagueEdition: LeagueEditionContext,
  access: LeagueTeamAccess,
  otherUserIds: Set<number>,
) {
  const base = evaluateCandidateBase(m, leagueEdition, otherUserIds);
  const decision = rosterRowPolicy(access, leagueEdition, {
    teamSeasonMemberId: m.id,
    isHeadCoach: m.isHeadCoach,
  });
  return toPublicCandidateItem(m, {
    ...base,
    canToggle: decision.canToggle && (base.selected || base.eligible),
    toggleLock: buildToggleLock(decision.lockReason),
  });
}

/** Maps one candidate row for admin consumers (includes phone and birthDate). */
export function mapAdminCandidate(
  m: CandidateRow,
  leagueEdition: LeagueEditionContext,
  otherUserIds: Set<number>,
) {
  return toAdminCandidateItem(
    m,
    evaluateCandidateBase(m, leagueEdition, otherUserIds),
  );
}
