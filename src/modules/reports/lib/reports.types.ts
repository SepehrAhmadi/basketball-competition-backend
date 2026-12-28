import type { PlayerPosition } from "../../../prisma/generated/prisma/enums.ts";
import type { StatCounters } from "../../competition/player-stats/lib/stats.rules.ts";

export interface ReportScopeFilter {
  organizerId?: number;
  province?: string;
  city?: string;
  seasonId?: number;
  ageCategoryId?: number;
  seriesId?: number;
  editionId?: number;
  organizationId?: number;
  teamId?: number;
  dateFrom?: Date;
  dateTo?: Date;
}

export interface AvailableScopeEdition {
  id: number;
  seriesId: number;
  seriesName: string;
  seasonId: number;
  seasonName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  status: string;
}

export interface AvailableScopes {
  seasons: { id: number; name: string }[];
  ageCategories: { id: number; name: string }[];
  series: { id: number; name: string; ageCategoryId: number }[];
  editions: AvailableScopeEdition[];
}

export interface DerivedStatTotals extends StatCounters {
  points: number;
  fgm: number;
  fga: number;
  trb: number;
  fgPct: number | null;
  fg2Pct: number | null;
  fg3Pct: number | null;
  ftPct: number | null;
  eff: number;
}

export interface PerGameStatAverages {
  points: number;
  fgm: number;
  fga: number;
  fg2m: number;
  fg2a: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  orb: number;
  drb: number;
  trb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
  eff: number;
}

export interface PlayerAggregateStats {
  gamesPlayed: number;
  gamesStarted: number;
  totals: DerivedStatTotals;
  perGame: PerGameStatAverages;
}

export interface TeamOutcomeTotals {
  gamesPlayed: number;
  wins: number;
  losses: number;
  forfeitLosses: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface TeamAggregateStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  winPct: number | null;
  forfeitLosses: number;
  pointsFor: number;
  pointsAgainst: number;
  ppgFor: number;
  ppgAgainst: number;
  pointDiff: number;
  boxScoreGames: number;
  totals: DerivedStatTotals;
  perGame: PerGameStatAverages;
}

export interface TeamTopPlayerHighlight {
  userId: number;
  fullName: string;
  photoUrl: string | null;
  gamesPlayed: number;
  perGameValue: number;
  totalValue: number;
}

export interface SingleTeamStatsResult {
  summary: TeamAggregateStats;
  topPlayers: {
    topScorer: TeamTopPlayerHighlight | null;
    topRebounder: TeamTopPlayerHighlight | null;
    topAssister: TeamTopPlayerHighlight | null;
    topEff: TeamTopPlayerHighlight | null;
  };
}

export interface PlayerGameLogItem {
  gameId: number;
  leagueEditionId: number;
  scheduledDate: string | null;
  scheduledTime: string | null;
  team: { id: number; name: string; logoUrl: string | null };
  opponent: { id: number; name: string; logoUrl: string | null };
  isHome: boolean;
  teamScore: number | null;
  opponentScore: number | null;
  result: "W" | "L" | null;
  league: {
    seriesId: number;
    seriesName: string;
    editionId: number;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
  isStarter: boolean;
  stats: DerivedStatTotals;
}

export interface HomeLeaderHighlight {
  userId: number;
  fullName: string;
  photoUrl: string | null;
  team: { id: number; name: string; logoUrl: string | null } | null;
  gamesPlayed: number;
  value: number;
}

export interface HomeTopLeadersResult {
  season: { id: number; name: string } | null;
  period?: { dateFrom: string | null; dateTo: string | null } | null;
  topEff: HomeLeaderHighlight | null;
  topScorer: HomeLeaderHighlight | null;
  topRebounder: HomeLeaderHighlight | null;
  topAssister: HomeLeaderHighlight | null;
}

export const PUBLIC_PLAYER_LEADER_METRICS = [
  "eff",
  "ppg",
  "rpg",
  "apg",
  "spg",
  "bpg",
  "fgPct",
  "fg3Pct",
  "ftPct",
] as const;

export type PublicPlayerLeaderMetric =
  (typeof PUBLIC_PLAYER_LEADER_METRICS)[number];

export const PUBLIC_TEAM_LEADER_METRICS = [
  "winPct",
  "ppgFor",
  "ppgAgainst",
  "pointDiff",
  "trb",
  "ast",
  "fgPct",
  "fg3Pct",
] as const;

export type PublicTeamLeaderMetric =
  (typeof PUBLIC_TEAM_LEADER_METRICS)[number];

export interface PlayerLeaderItem {
  rank: number;
  userId: number;
  fullName: string;
  photoUrl: string | null;
  team: {
    id: number;
    name: string;
    logoUrl: string | null;
    organization: { id: number; name: string };
  } | null;
  gamesPlayed: number;
  gamesStarted: number;
  metricValue: number;
  perGame: PerGameStatAverages;
  totals: DerivedStatTotals;
}

export interface TeamLeaderItem {
  rank: number;
  teamId: number;
  name: string;
  logoUrl: string | null;
  organization: { id: number; name: string };
  ageCategory: { id: number; name: string } | null;
  metricValue: number;
  summary: TeamAggregateStats;
}

export interface SingleGamePlayerRecord {
  userId: number;
  fullName: string;
  photoUrl: string | null;
  team: { id: number; name: string; logoUrl: string | null };
  opponent: { id: number; name: string; logoUrl: string | null };
  gameId: number;
  leagueEditionId: number;
  scheduledDate: string | null;
  league: {
    seriesId: number;
    seriesName: string;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
  value: number;
}

export interface SingleGameMatchRecord {
  gameId: number;
  leagueEditionId: number;
  scheduledDate: string | null;
  scheduledTime: string | null;
  homeTeam: { id: number; name: string; logoUrl: string | null };
  awayTeam: { id: number; name: string; logoUrl: string | null };
  homeScore: number;
  awayScore: number;
  totalPoints: number;
  margin: number;
  league: {
    seriesId: number;
    seriesName: string;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
}

export interface SingleGameTeamRecord {
  team: { id: number; name: string; logoUrl: string | null };
  opponent: { id: number; name: string; logoUrl: string | null };
  teamScore: number | null;
  opponentScore: number | null;
  gameId: number;
  leagueEditionId: number;
  scheduledDate: string | null;
  league: {
    seriesId: number;
    seriesName: string;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
  value: number;
}

export interface RecordsReportResult {
  playerHighs: {
    mostPoints: SingleGamePlayerRecord | null;
    mostRebounds: SingleGamePlayerRecord | null;
    mostAssists: SingleGamePlayerRecord | null;
    mostSteals: SingleGamePlayerRecord | null;
    mostBlocks: SingleGamePlayerRecord | null;
    mostThreePointers: SingleGamePlayerRecord | null;
    highestEfficiency: SingleGamePlayerRecord | null;
  };
  gameHighs: {
    highestScoringGame: SingleGameMatchRecord | null;
    closestGame: SingleGameMatchRecord | null;
    largestMarginGame: SingleGameMatchRecord | null;
    mostTeamRebounds: SingleGameTeamRecord | null;
  };
}

export type ReportDisplayMode = "perGame" | "total";

export const ADMIN_PLAYER_SORT_FIELDS = [
  "eff",
  "points",
  "trb",
  "orb",
  "drb",
  "ast",
  "stl",
  "blk",
  "tov",
  "pf",
  "fgm",
  "fga",
  "fgPct",
  "fg2m",
  "fg2a",
  "fg2Pct",
  "fg3m",
  "fg3a",
  "fg3Pct",
  "ftm",
  "fta",
  "ftPct",
  "gp",
  "gs",
  "fullName",
] as const;

export type AdminPlayerSortField = (typeof ADMIN_PLAYER_SORT_FIELDS)[number];

export const ADMIN_TEAM_SORT_FIELDS = [
  "winPct",
  "wins",
  "losses",
  "forfeitLosses",
  "gp",
  "ppgFor",
  "ppgAgainst",
  "pointDiff",
  "pointsFor",
  "pointsAgainst",
  "trb",
  "ast",
  "stl",
  "blk",
  "tov",
  "pf",
  "fgPct",
  "fg3Pct",
  "ftPct",
  "eff",
  "name",
] as const;

export type AdminTeamSortField = (typeof ADMIN_TEAM_SORT_FIELDS)[number];

export const ADMIN_ORG_SORT_FIELDS = [
  "winPct",
  "wins",
  "losses",
  "gamesPlayed",
  "activeTeamsCount",
  "editionsCount",
  "playersCount",
  "coachesCount",
  "name",
] as const;

export type AdminOrgSortField = (typeof ADMIN_ORG_SORT_FIELDS)[number];

export interface AdminPlayerReportRow {
  userId: number;
  fullName: string;
  photoUrl: string | null;
  positions: PlayerPosition[];
  team: { id: number; name: string; logoUrl: string | null } | null;
  organization: { id: number; name: string } | null;
  ageCategory: { id: number; name: string } | null;
  gamesPlayed: number;
  gamesStarted: number;
  totals: DerivedStatTotals;
  perGame: PerGameStatAverages;
}

export interface AdminTeamReportRow {
  teamId: number;
  name: string;
  logoUrl: string | null;
  status: string;
  organization: { id: number; name: string };
  ageCategory: { id: number; name: string } | null;
  summary: TeamAggregateStats;
}

export interface AdminTeamDetailReport {
  team: {
    id: number;
    name: string;
    logoUrl: string | null;
    status: string;
    organization: { id: number; name: string; logoUrl: string | null };
    ageCategory: { id: number; name: string } | null;
  };
  summary: TeamAggregateStats;
  players: AdminPlayerReportRow[];
  games: {
    gameId: number;
    leagueEditionId: number;
    status: string;
    resultType: string | null;
    scheduledDate: string | null;
    scheduledTime: string | null;
    isHome: boolean;
    teamScore: number | null;
    opponentScore: number | null;
    result: "W" | "L" | null;
    opponent: { id: number; name: string; logoUrl: string | null };
    league: {
      seriesId: number;
      seriesName: string;
      ageCategory: { id: number; name: string };
      season: { id: number; name: string };
    };
  }[];
}

export interface AdminCompetitionsReport {
  gamesSummary: {
    total: number;
    scheduled: number;
    live: number;
    finished: number;
    finishedNormal: number;
    finishedForfeit: number;
    canceled: number;
    completionPct: number | null;
  };
  scoringSummary: {
    totalPointsScored: number;
    avgTotalPointsPerGame: number;
    avgWinningMargin: number;
    avgFgPct: number | null;
    avgFg3Pct: number | null;
    avgFtPct: number | null;
  };
  editions: {
    editionId: number;
    status: string;
    series: { id: number; name: string; logoUrl: string | null };
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
    teamsCount: number;
    totalGames: number;
    scheduledGames: number;
    liveGames: number;
    finishedGames: number;
    forfeitGames: number;
    canceledGames: number;
  }[];
  records: RecordsReportResult;
}

export interface AdminOrganizationReportRow {
  organizationId: number;
  name: string;
  logoUrl: string | null;
  city: string | null;
  status: string;
  activeTeamsCount: number;
  editionsCount: number;
  playersCount: number;
  coachesCount: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  forfeitLosses: number;
  winPct: number | null;
}

export interface AuditGameItem {
  gameId: number;
  leagueEditionId: number;
  status: string;
  resultType: string | null;
  scheduledDate: string | null;
  scheduledTime: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homeTeam: { id: number; name: string; logoUrl: string | null };
  awayTeam: { id: number; name: string; logoUrl: string | null };
  league: {
    seriesId: number;
    seriesName: string;
    ageCategory: { id: number; name: string };
    season: { id: number; name: string };
  };
}

export interface AuditScoreMismatchItem extends AuditGameItem {
  homeStatsPoints: number;
  awayStatsPoints: number;
}

export interface AuditForfeitItem extends AuditGameItem {
  forfeitTeam: { id: number; name: string } | null;
}

export interface AuditHighFoulPlayerItem {
  userId: number;
  fullName: string;
  photoUrl: string | null;
  team: { id: number; name: string } | null;
  gamesPlayed: number;
  totalFouls: number;
  foulsPerGame: number;
}

export interface AdminAuditReport {
  summary: {
    finishedWithoutStatsCount: number;
    scoreMismatchesCount: number;
    overdueScheduledCount: number;
    forfeitsCount: number;
  };
  finishedWithoutStats: AuditGameItem[];
  scoreMismatches: AuditScoreMismatchItem[];
  overdueScheduled: AuditGameItem[];
  forfeits: AuditForfeitItem[];
  highFoulPlayers: AuditHighFoulPlayerItem[];
}

export interface AdminDashboardReport {
  activeSeason: { id: number; name: string } | null;
  overview: {
    activeOrganizationsCount: number;
    activeTeamsCount: number;
    activePlayersCount: number;
    activeCoachesCount: number;
    openEditionsCount: number;
    registrationEditionsCount: number;
    liveGamesCount: number;
    finishedGamesInActiveSeason: number;
  };
  auditAlerts: {
    finishedWithoutStatsCount: number;
    scoreMismatchesCount: number;
    overdueScheduledCount: number;
    forfeitsCount: number;
  };
  todayGames: AuditGameItem[];
  games: {
    live: AuditGameItem[];
    upcoming: AuditGameItem[];
    finished: AuditGameItem[];
  };
}
