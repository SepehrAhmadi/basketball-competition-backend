import type {
  LeagueRegistrationMode,
  LeagueStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { EditionSummary } from "./league-edition.mapper.ts";

export type RosterRole = "ADMIN" | "MANAGER" | "HEAD_COACH" | "MEMBER" | null;

export interface LeagueTeamAccess {
  rosterRole: RosterRole;
  // teamMemberId of the caller's own league-roster row, if any
  ownTeamMemberId: number | null;
}

export type LeagueRole = "MANAGER" | "HEAD_COACH" | "COACH" | "PLAYER";

export const LEAGUE_ROLE_ORDER: readonly LeagueRole[] = [
  "MANAGER",
  "HEAD_COACH",
  "COACH",
  "PLAYER",
];

export interface LeagueEditionContext {
  id: number;
  organizerId: number;
  series: { id: number; name: string; logoUrl: string | null };
  status: LeagueStatus;
  rosterDeadline: Date | null;
  maxTeams: number | null;
  registrationMode: LeagueRegistrationMode;
  minPlayersPerTeam: number | null;
  maxPlayersPerTeam: number | null;
  activeTeamsCount: number;
  seasonId: number;
  seasonName: string;
  ageCategoryId: number;
  minBirthDate: Date | null;
  summary: EditionSummary;
}

export interface MyRosterRow {
  leagueEditionId: number;
  leagueTeamId: number;
  teamMemberId: number | null;
  userId: number;
  role: "COACH" | "PLAYER";
  isHeadCoach: boolean;
}
