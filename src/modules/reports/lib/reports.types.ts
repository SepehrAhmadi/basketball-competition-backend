import type { StatCounters } from "../../competition/player-stats/lib/stats.rules.ts";

export interface ReportScopeFilter {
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
  topEff: HomeLeaderHighlight | null;
  topScorer: HomeLeaderHighlight | null;
  topRebounder: HomeLeaderHighlight | null;
  topAssister: HomeLeaderHighlight | null;
}
