import { gregorianToJalali } from "../../../../utils/date.util.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type {
  GroupRoundType,
  LeagueFormat,
  LeagueRegistrationMode,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";
import type { LeagueTeamCan } from "../league-editions.policy.ts";
import type { Advisory } from "../../../../shared/advisory.ts";
import type { ToggleLockCode } from "./league-edition.advisories.ts";
import {
  isEditionFull,
  remainingEditionSlots,
  type IneligibilityReason,
} from "./league-edition.rules.ts";

export const leagueEditionInclude = {
  series: { select: { id: true, name: true, logoUrl: true } },
  ageCategoryCutoff: {
    include: {
      ageCategory: { select: { id: true, name: true } },
      season: { select: { id: true, name: true } },
    },
  },
  _count: {
    select: {
      teams: {
        where: { status: "ACTIVE", team: { status: { not: "DELETED" } } },
      },
    },
  },
} as const;

export const leagueTeamInclude = {
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      organization: { select: { id: true, name: true } },
    },
  },
} as const;

export const leagueTeamListInclude = {
  ...leagueTeamInclude,
  _count: { select: { members: { where: { status: "ACTIVE" } } } },
} as const;

export const memberInclude = {
  teamSeasonMember: {
    select: {
      id: true,
      role: true,
      jerseyNumber: true,
      isHeadCoach: true,
      user: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          phone: true,
          birthDate: true,
        },
      },
    },
  },
} as const;

/** Shared filter for ACTIVE league teams of non-deleted teams. */
export function activeLeagueTeamWhere(
  leagueEditionId?: number,
): Prisma.LeagueTeamWhereInput {
  return {
    ...(leagueEditionId !== undefined ? { leagueEditionId } : {}),
    status: "ACTIVE",
    team: { status: { not: "DELETED" } },
  };
}

export function visibleLeagueTeamWhere(
  leagueEditionId: number,
  leagueStatus: LeagueStatus,
  search?: string,
): Prisma.LeagueTeamWhereInput {
  const finished = leagueStatus === "FINISHED";
  const base: Prisma.LeagueTeamWhereInput = finished
    ? { leagueEditionId, status: "ACTIVE" }
    : activeLeagueTeamWhere(leagueEditionId);
  if (!search) return base;
  return {
    ...base,
    team: {
      ...(finished ? {} : { status: { not: "DELETED" } }),
      name: { contains: search },
    },
  };
}

type LeagueEditionRow = {
  id: number;
  series: { id: number; name: string; logoUrl: string | null };
  description: string | null;
  status: LeagueStatus;
  startDate: Date | null;
  endDate: Date | null;
  rosterDeadline: Date | null;
  ageCategoryCutoffId: number;
  format: LeagueFormat | null;
  winPoints: number;
  lossPoints: number;
  groupRoundType: GroupRoundType | null;
  defaultQualifiersPerGroup: number | null;
  maxTeams: number | null;
  registrationMode: LeagueRegistrationMode;
  minPlayersPerTeam: number | null;
  maxPlayersPerTeam: number | null;
  createdAt: Date;
  updatedAt: Date;
  ageCategoryCutoff: {
    minBirthDate: Date;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
  _count: { teams: number };
};

export function toLeagueEditionResponse(row: LeagueEditionRow) {
  const teamsCount = row._count.teams;
  return {
    id: row.id,
    series: {
      ...row.series,
      logoUrl: getPublicFileUrl(row.series.logoUrl, process.env.BASE_URL),
    },
    description: row.description,
    status: row.status,
    startDate: gregorianToJalali(row.startDate),
    endDate: gregorianToJalali(row.endDate),
    rosterDeadline: gregorianToJalali(row.rosterDeadline),
    ageCategoryCutoffId: row.ageCategoryCutoffId,
    format: row.format,
    winPoints: row.winPoints,
    lossPoints: row.lossPoints,
    groupRoundType: row.groupRoundType,
    defaultQualifiersPerGroup: row.defaultQualifiersPerGroup,
    maxTeams: row.maxTeams,
    registrationMode: row.registrationMode,
    minPlayersPerTeam: row.minPlayersPerTeam,
    maxPlayersPerTeam: row.maxPlayersPerTeam,
    ageCategory: row.ageCategoryCutoff.ageCategory,
    season: row.ageCategoryCutoff.season,
    minBirthDate: gregorianToJalali(row.ageCategoryCutoff.minBirthDate),
    teamsCount,
    remainingSlots: remainingEditionSlots(teamsCount, row.maxTeams),
    isFull: isEditionFull(teamsCount, row.maxTeams),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const editionSummarySelect = {
  id: true,
  status: true,
  format: true,
  winPoints: true,
  lossPoints: true,
  groupRoundType: true,
  defaultQualifiersPerGroup: true,
  rosterDeadline: true,
  maxTeams: true,
  registrationMode: true,
  minPlayersPerTeam: true,
  maxPlayersPerTeam: true,
  series: { select: { id: true, name: true, logoUrl: true } },
  ageCategoryCutoff: {
    select: {
      season: { select: { id: true, name: true } },
      ageCategory: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.LeagueEditionSelect;

export type EditionSummaryRow = Prisma.LeagueEditionGetPayload<{
  select: typeof editionSummarySelect;
}>;

export function toEditionSummary(row: EditionSummaryRow) {
  return {
    id: row.id,
    status: row.status,
    format: row.format,
    winPoints: row.winPoints,
    lossPoints: row.lossPoints,
    groupRoundType: row.groupRoundType,
    defaultQualifiersPerGroup: row.defaultQualifiersPerGroup,
    rosterDeadline: gregorianToJalali(row.rosterDeadline),
    maxTeams: row.maxTeams,
    registrationMode: row.registrationMode,
    minPlayersPerTeam: row.minPlayersPerTeam,
    maxPlayersPerTeam: row.maxPlayersPerTeam,
    series: {
      ...row.series,
      logoUrl: getPublicFileUrl(row.series.logoUrl, process.env.BASE_URL),
    },
    season: row.ageCategoryCutoff.season,
    ageCategory: row.ageCategoryCutoff.ageCategory,
  };
}

export type EditionSummary = ReturnType<typeof toEditionSummary>;

type LeagueTeamRow = {
  id: number;
  status: string;
  createdAt: Date;
  team: { id: number; name: string; logoUrl: string | null };
  organization: { id: number; name: string };
  membersCount?: number;
  can?: LeagueTeamCan;
};

export function toLeagueTeamItem(row: LeagueTeamRow, can?: LeagueTeamCan) {
  return {
    id: row.id,
    status: row.status,
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, process.env.BASE_URL),
    },
    organization: row.organization,
    ...(row.membersCount !== undefined
      ? { membersCount: row.membersCount }
      : {}),
    createdAt: row.createdAt,
    ...(can !== undefined ? { can } : {}),
  };
}

type LeagueTeamListRow = {
  id: number;
  status: string;
  createdAt: Date;
  team: {
    id: number;
    name: string;
    logoUrl: string | null;
    organization: { id: number; name: string };
  };
  _count: { members: number };
};

/** Maps a league-team list row (with member count) to the API shape. */
export function toLeagueTeamListItem(
  row: LeagueTeamListRow,
  can?: LeagueTeamCan,
) {
  return toLeagueTeamItem(
    {
      id: row.id,
      status: row.status,
      createdAt: row.createdAt,
      team: { id: row.team.id, name: row.team.name, logoUrl: row.team.logoUrl },
      organization: row.team.organization,
      membersCount: row._count.members,
    },
    can,
  );
}

type MemberRow = {
  id: number;
  teamSeasonMemberId: number;
  userId: number;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  jerseyNumber: number | null;
  isHeadCoach: boolean;
};

export function toPublicMemberItem(row: MemberRow) {
  return {
    id: row.id,
    teamSeasonMemberId: row.teamSeasonMemberId,
    userId: row.userId,
    fullName: row.fullName,
    avatarUrl: getPublicFileUrl(row.avatarUrl, process.env.BASE_URL),
    role: row.role,
    jerseyNumber: row.jerseyNumber,
    isHeadCoach: row.isHeadCoach,
  };
}

export function toAdminMemberItem(
  row: MemberRow & { phone: string | null; birthDate: Date | null },
) {
  return {
    ...toPublicMemberItem(row),
    phone: row.phone,
    birthDate: gregorianToJalali(row.birthDate),
  };
}

type LeagueTeamMemberRow = {
  id: number;
  teamSeasonMember: {
    id: number;
    role: string;
    jerseyNumber: number | null;
    isHeadCoach: boolean;
    user: {
      id: number;
      fullName: string;
      avatarUrl: string | null;
      phone: string | null;
      birthDate: Date | null;
    };
  };
};

export function toLeagueTeamMemberRow(row: LeagueTeamMemberRow) {
  return {
    id: row.id,
    teamSeasonMemberId: row.teamSeasonMember.id,
    userId: row.teamSeasonMember.user.id,
    fullName: row.teamSeasonMember.user.fullName,
    avatarUrl: row.teamSeasonMember.user.avatarUrl,
    role: row.teamSeasonMember.role,
    jerseyNumber: row.teamSeasonMember.jerseyNumber,
    isHeadCoach: row.teamSeasonMember.isHeadCoach,
    phone: row.teamSeasonMember.user.phone,
    birthDate: row.teamSeasonMember.user.birthDate,
  };
}

// head coach first, COACH before PLAYER, then jersey number, then id.
// (jerseyNumber NULLs follow the database default ordering.)
export const memberOrderBy: Prisma.LeagueTeamMemberOrderByWithRelationInput[] = [
  { teamSeasonMember: { isHeadCoach: "desc" } },
  { teamSeasonMember: { role: "asc" } },
  { teamSeasonMember: { jerseyNumber: "asc" } },
  { id: "asc" },
];

export const teamSeasonMemberOrderBy: Prisma.TeamSeasonMemberOrderByWithRelationInput[] = [
  { isHeadCoach: "desc" },
  { role: "asc" },
  { jerseyNumber: "asc" },
  { id: "asc" },
];

export type CandidateRow = {
  id: number;
  userId: number;
  role: string;
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  user: {
    fullName: string;
    avatarUrl: string | null;
    phone: string | null;
    birthDate: Date | null;
  };
  leagueMemberships: { id: number }[];
};

export interface CandidateBaseExtras {
  selected: boolean;
  eligible: boolean;
  ineligibility: Advisory<IneligibilityReason> | null;
}

export interface PublicCandidateExtras extends CandidateBaseExtras {
  canToggle: boolean;
  toggleLock: Advisory<ToggleLockCode> | null;
}

function toCandidateBase(row: CandidateRow, extras: CandidateBaseExtras) {
  return {
    leagueTeamMemberId: extras.selected ? row.leagueMemberships[0].id : null,
    teamSeasonMemberId: row.id,
    userId: row.userId,
    fullName: row.user.fullName,
    avatarUrl: getPublicFileUrl(row.user.avatarUrl, process.env.BASE_URL),
    role: row.role,
    jerseyNumber: row.jerseyNumber,
    isHeadCoach: row.isHeadCoach,
    selected: extras.selected,
    eligible: extras.eligible,
    ineligibility: extras.ineligibility,
  };
}

/** Maps a roster candidate row for public/app consumers (includes toggle flags). */
export function toPublicCandidateItem(
  row: CandidateRow,
  extras: PublicCandidateExtras,
) {
  return {
    ...toCandidateBase(row, extras),
    canToggle: extras.canToggle,
    toggleLock: extras.toggleLock,
  };
}

/** Maps a roster candidate row for admin consumers (adds phone and birthDate). */
export function toAdminCandidateItem(
  row: CandidateRow,
  extras: CandidateBaseExtras,
) {
  return {
    ...toCandidateBase(row, extras),
    phone: row.user.phone,
    birthDate: gregorianToJalali(row.user.birthDate),
  };
}


