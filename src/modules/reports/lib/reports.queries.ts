import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import {
  dateDayEnd,
  dateDayStart,
  gregorianToJalali,
} from "../../../utils/date.util.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import {
  computeDerivedStats,
  ZERO_STAT_COUNTERS,
  type StatCounters,
} from "../../competition/player-stats/lib/stats.rules.ts";
import {
  buildPlayerStatsSummary,
  buildTeamStatsSummary,
  round1,
} from "./reports.rules.ts";
import type {
  AvailableScopeEdition,
  AvailableScopes,
  HomeLeaderHighlight,
  HomeTopLeadersResult,
  PlayerAggregateStats,
  PlayerGameLogItem,
  PlayerLeaderItem,
  PublicPlayerLeaderMetric,
  PublicTeamLeaderMetric,
  RecordsReportResult,
  ReportScopeFilter,
  SingleGameMatchRecord,
  SingleGamePlayerRecord,
  SingleGameTeamRecord,
  SingleTeamStatsResult,
  TeamLeaderItem,
  TeamTopPlayerHighlight,
} from "./reports.types.ts";

export const PUBLIC_GAME_SQL = Prisma.sql`
  le.status <> 'INACTIVE'
  AND ls.status = 'ACTIVE'
  AND orgz.status = 'ACTIVE'
  AND (
    g.bracket_series_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM bracket_series bs
      INNER JOIN league_brackets lb ON lb.id = bs.bracket_id
      WHERE bs.id = g.bracket_series_id AND lb.status = 'PUBLISHED'
    )
  )
`;

export const PLAYER_APPEARED_SQL = Prisma.sql`(
  pgs.is_starter = 1
  OR (
    pgs.fg2m + pgs.fg2a + pgs.fg3m + pgs.fg3a + pgs.ftm + pgs.fta +
    pgs.orb + pgs.drb + pgs.ast + pgs.stl + pgs.blk + pgs.tov + pgs.pf
  ) > 0
  OR EXISTS (
    SELECT 1
    FROM game_events ge
    WHERE ge.game_id = pgs.game_id
      AND ge.league_team_member_id = pgs.league_team_member_id
      AND ge.event_type = 'SUB_IN'
  )
)`;

export const EFF_ROW_EXPR = Prisma.sql`(
  (pgs.points + pgs.orb + pgs.drb + pgs.ast + pgs.stl + pgs.blk) -
  (((pgs.fg2a + pgs.fg3a) - (pgs.fg2m + pgs.fg3m)) + (pgs.fta - pgs.ftm) + pgs.tov)
)`;

export function escapeLike(term: string): string {
  return `%${term.replace(/[|%_]/g, "|$&")}%`;
}

export function buildScopeSql(scope: ReportScopeFilter): Prisma.Sql {
  const clauses: Prisma.Sql[] = [];
  if (scope.organizerId !== undefined) {
    clauses.push(Prisma.sql`AND le.organizer_id = ${scope.organizerId}`);
  }
  if (scope.province !== undefined) {
    clauses.push(Prisma.sql`AND orgz.province = ${scope.province}`);
  }
  if (scope.city !== undefined) {
    clauses.push(Prisma.sql`AND orgz.city = ${scope.city}`);
  }
  if (scope.seasonId !== undefined) {
    clauses.push(Prisma.sql`AND acc.season_id = ${scope.seasonId}`);
  }
  if (scope.ageCategoryId !== undefined) {
    clauses.push(Prisma.sql`AND ls.age_category_id = ${scope.ageCategoryId}`);
  }
  if (scope.seriesId !== undefined) {
    clauses.push(Prisma.sql`AND le.series_id = ${scope.seriesId}`);
  }
  if (scope.editionId !== undefined) {
    clauses.push(Prisma.sql`AND le.id = ${scope.editionId}`);
  }
  if (scope.dateFrom !== undefined) {
    clauses.push(Prisma.sql`AND g.scheduled_date >= ${dateDayStart(scope.dateFrom)}`);
  }
  if (scope.dateTo !== undefined) {
    clauses.push(Prisma.sql`AND g.scheduled_date <= ${dateDayEnd(scope.dateTo)}`);
  }
  return clauses.length > 0 ? Prisma.join(clauses, " ") : Prisma.empty;
}

function toAvailableScopes(
  editions: AvailableScopeEdition[],
): AvailableScopes {
  const seasonMap = new Map<number, { id: number; name: string }>();
  const ageMap = new Map<number, { id: number; name: string }>();
  const seriesMap = new Map<
    number,
    { id: number; name: string; ageCategoryId: number }
  >();

  for (const e of editions) {
    if (!seasonMap.has(e.seasonId)) {
      seasonMap.set(e.seasonId, { id: e.seasonId, name: e.seasonName });
    }
    if (!ageMap.has(e.ageCategoryId)) {
      ageMap.set(e.ageCategoryId, {
        id: e.ageCategoryId,
        name: e.ageCategoryName,
      });
    }
    if (!seriesMap.has(e.seriesId)) {
      seriesMap.set(e.seriesId, {
        id: e.seriesId,
        name: e.seriesName,
        ageCategoryId: e.ageCategoryId,
      });
    }
  }

  return {
    seasons: [...seasonMap.values()],
    ageCategories: [...ageMap.values()],
    series: [...seriesMap.values()],
    editions,
  };
}

interface RawScopeEditionRow {
  id: number;
  seriesId: number;
  seriesName: string;
  seasonId: number;
  seasonName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  status: string;
}

function mapRawEditions(rows: RawScopeEditionRow[]): AvailableScopeEdition[] {
  return rows.map((r) => ({
    id: Number(r.id),
    seriesId: Number(r.seriesId),
    seriesName: r.seriesName,
    seasonId: Number(r.seasonId),
    seasonName: r.seasonName,
    ageCategoryId: Number(r.ageCategoryId),
    ageCategoryName: r.ageCategoryName,
    status: r.status,
  }));
}

export async function queryTeamAvailableScopes(
  teamId: number,
): Promise<AvailableScopes> {
  const rows = await prisma.$queryRaw<RawScopeEditionRow[]>`
    SELECT DISTINCT
      le.id AS id,
      ls.id AS seriesId,
      ls.name AS seriesName,
      s.id AS seasonId,
      s.name AS seasonName,
      ac.id AS ageCategoryId,
      ac.name AS ageCategoryName,
      le.status AS status,
      s.start_date AS seasonStartDate
    FROM league_teams lt
    INNER JOIN league_editions le ON le.id = lt.league_edition_id
    INNER JOIN organizers orgz ON orgz.id = le.organizer_id
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    INNER JOIN seasons s ON s.id = acc.season_id
    INNER JOIN age_categories ac ON ac.id = ls.age_category_id
    WHERE lt.team_id = ${teamId}
      AND lt.status = 'ACTIVE'
      AND le.status <> 'INACTIVE'
      AND ls.status = 'ACTIVE'
      AND orgz.status = 'ACTIVE'
    ORDER BY s.start_date DESC, le.id DESC
  `;
  return toAvailableScopes(mapRawEditions(rows));
}

export async function queryPlayerAvailableScopes(
  userId: number,
): Promise<AvailableScopes> {
  const rows = await prisma.$queryRaw<RawScopeEditionRow[]>`
    SELECT DISTINCT
      le.id AS id,
      ls.id AS seriesId,
      ls.name AS seriesName,
      s.id AS seasonId,
      s.name AS seasonName,
      ac.id AS ageCategoryId,
      ac.name AS ageCategoryName,
      le.status AS status,
      s.start_date AS seasonStartDate
    FROM league_team_members ltm
    INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
    INNER JOIN league_editions le ON le.id = lt.league_edition_id
    INNER JOIN organizers orgz ON orgz.id = le.organizer_id
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    INNER JOIN seasons s ON s.id = acc.season_id
    INNER JOIN age_categories ac ON ac.id = ls.age_category_id
    WHERE ltm.user_id = ${userId}
      AND ltm.status = 'ACTIVE'
      AND lt.status = 'ACTIVE'
      AND le.status <> 'INACTIVE'
      AND ls.status = 'ACTIVE'
      AND orgz.status = 'ACTIVE'
    ORDER BY s.start_date DESC, le.id DESC
  `;
  return toAvailableScopes(mapRawEditions(rows));
}

export interface RawStatTotalsRow {
  gamesPlayed: bigint | number;
  gamesStarted?: bigint | number;
  fg2m: bigint | number | null;
  fg2a: bigint | number | null;
  fg3m: bigint | number | null;
  fg3a: bigint | number | null;
  ftm: bigint | number | null;
  fta: bigint | number | null;
  orb: bigint | number | null;
  drb: bigint | number | null;
  ast: bigint | number | null;
  stl: bigint | number | null;
  blk: bigint | number | null;
  tov: bigint | number | null;
  pf: bigint | number | null;
}

export function rowToCounters(row?: RawStatTotalsRow): StatCounters {
  if (!row) return { ...ZERO_STAT_COUNTERS };
  return {
    fg2m: Number(row.fg2m ?? 0),
    fg2a: Number(row.fg2a ?? 0),
    fg3m: Number(row.fg3m ?? 0),
    fg3a: Number(row.fg3a ?? 0),
    ftm: Number(row.ftm ?? 0),
    fta: Number(row.fta ?? 0),
    orb: Number(row.orb ?? 0),
    drb: Number(row.drb ?? 0),
    ast: Number(row.ast ?? 0),
    stl: Number(row.stl ?? 0),
    blk: Number(row.blk ?? 0),
    tov: Number(row.tov ?? 0),
    pf: Number(row.pf ?? 0),
  };
}

interface RawTeamOutcomeRow {
  gamesPlayed: bigint | number;
  wins: bigint | number | null;
  losses: bigint | number | null;
  forfeitLosses: bigint | number | null;
  pointsFor: bigint | number | null;
  pointsAgainst: bigint | number | null;
}

interface RawTeamTopPlayerRow {
  category: string;
  userId: number;
  fullName: string;
  rawPhoto: string | null;
  gp: bigint | number;
  totalVal: bigint | number;
  perGameVal: number | string;
}

export async function querySingleTeamStats(
  teamId: number,
  scope: ReportScopeFilter = {},
): Promise<SingleTeamStatsResult> {
  const scopeSql = buildScopeSql(scope);
  const baseUrl = process.env.BASE_URL;

  const [outcomeRows, boxRows, topRows] = await Promise.all([
    prisma.$queryRaw<RawTeamOutcomeRow[]>`
      WITH team_games AS (
        SELECT
          g.id AS game_id,
          COALESCE(g.home_score, 0) AS points_for,
          COALESCE(g.away_score, 0) AS points_against,
          CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS is_win,
          CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS is_loss,
          CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS is_forfeit_loss
        FROM league_teams lt
        INNER JOIN games g ON g.home_league_team_id = lt.id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.team_id = ${teamId}
          AND lt.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND ${PUBLIC_GAME_SQL}
          ${scopeSql}
        UNION ALL
        SELECT
          g.id AS game_id,
          COALESCE(g.away_score, 0) AS points_for,
          COALESCE(g.home_score, 0) AS points_against,
          CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS is_win,
          CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS is_loss,
          CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS is_forfeit_loss
        FROM league_teams lt
        INNER JOIN games g ON g.away_league_team_id = lt.id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.team_id = ${teamId}
          AND lt.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND ${PUBLIC_GAME_SQL}
          ${scopeSql}
      )
      SELECT
        COUNT(*) AS gamesPlayed,
        COALESCE(SUM(is_win), 0) AS wins,
        COALESCE(SUM(is_loss), 0) AS losses,
        COALESCE(SUM(is_forfeit_loss), 0) AS forfeitLosses,
        COALESCE(SUM(points_for), 0) AS pointsFor,
        COALESCE(SUM(points_against), 0) AS pointsAgainst
      FROM team_games
    `,
    prisma.$queryRaw<RawStatTotalsRow[]>`
      SELECT
        COUNT(DISTINCT CASE WHEN ${PLAYER_APPEARED_SQL} THEN pgs.game_id END) AS gamesPlayed,
        COALESCE(SUM(pgs.fg2m), 0) AS fg2m,
        COALESCE(SUM(pgs.fg2a), 0) AS fg2a,
        COALESCE(SUM(pgs.fg3m), 0) AS fg3m,
        COALESCE(SUM(pgs.fg3a), 0) AS fg3a,
        COALESCE(SUM(pgs.ftm), 0) AS ftm,
        COALESCE(SUM(pgs.fta), 0) AS fta,
        COALESCE(SUM(pgs.orb), 0) AS orb,
        COALESCE(SUM(pgs.drb), 0) AS drb,
        COALESCE(SUM(pgs.ast), 0) AS ast,
        COALESCE(SUM(pgs.stl), 0) AS stl,
        COALESCE(SUM(pgs.blk), 0) AS blk,
        COALESCE(SUM(pgs.tov), 0) AS tov,
        COALESCE(SUM(pgs.pf), 0) AS pf
      FROM league_teams lt
      INNER JOIN player_game_stats pgs ON pgs.league_team_id = lt.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN organizers orgz ON orgz.id = le.organizer_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE lt.team_id = ${teamId}
        AND lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        ${scopeSql}
    `,
    prisma.$queryRaw<RawTeamTopPlayerRow[]>`
      WITH team_player_agg AS (
        SELECT
          u.id AS userId,
          MAX(u.full_name) AS fullName,
          MAX(COALESCE(p.photo_url, u.avatar_url)) AS rawPhoto,
          COUNT(DISTINCT pgs.game_id) AS gp,
          SUM(pgs.points) AS totalPts,
          SUM(pgs.orb + pgs.drb) AS totalTrb,
          SUM(pgs.ast) AS totalAst,
          SUM(${EFF_ROW_EXPR}) AS totalEff,
          SUM(pgs.points) / COUNT(DISTINCT pgs.game_id) AS avgPts,
          SUM(pgs.orb + pgs.drb) / COUNT(DISTINCT pgs.game_id) AS avgTrb,
          SUM(pgs.ast) / COUNT(DISTINCT pgs.game_id) AS avgAst,
          SUM(${EFF_ROW_EXPR}) / COUNT(DISTINCT pgs.game_id) AS avgEff
        FROM league_teams lt
        INNER JOIN player_game_stats pgs ON pgs.league_team_id = lt.id
        INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
        INNER JOIN users u ON u.id = ltm.user_id
        LEFT JOIN players p ON p.user_id = u.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.team_id = ${teamId}
          AND lt.status = 'ACTIVE'
          AND ltm.status = 'ACTIVE'
          AND u.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ${PUBLIC_GAME_SQL}
          AND ${PLAYER_APPEARED_SQL}
          ${scopeSql}
        GROUP BY u.id
        HAVING gp >= 1
      ),
      ranked AS (
        SELECT 'SCORER' AS category, userId, fullName, rawPhoto, gp, totalPts AS totalVal, avgPts AS perGameVal,
               ROW_NUMBER() OVER (ORDER BY avgPts DESC, totalPts DESC, userId ASC) AS rn
        FROM team_player_agg
        UNION ALL
        SELECT 'REBOUNDER' AS category, userId, fullName, rawPhoto, gp, totalTrb AS totalVal, avgTrb AS perGameVal,
               ROW_NUMBER() OVER (ORDER BY avgTrb DESC, totalTrb DESC, userId ASC) AS rn
        FROM team_player_agg
        UNION ALL
        SELECT 'ASSISTER' AS category, userId, fullName, rawPhoto, gp, totalAst AS totalVal, avgAst AS perGameVal,
               ROW_NUMBER() OVER (ORDER BY avgAst DESC, totalAst DESC, userId ASC) AS rn
        FROM team_player_agg
        UNION ALL
        SELECT 'EFF' AS category, userId, fullName, rawPhoto, gp, totalEff AS totalVal, avgEff AS perGameVal,
               ROW_NUMBER() OVER (ORDER BY avgEff DESC, totalEff DESC, userId ASC) AS rn
        FROM team_player_agg
      )
      SELECT category, userId, fullName, rawPhoto, gp, totalVal, perGameVal
      FROM ranked
      WHERE rn = 1
    `,
  ]);

  const outcome = outcomeRows[0];
  const box = boxRows[0];

  const summary = buildTeamStatsSummary(
    {
      gamesPlayed: Number(outcome?.gamesPlayed ?? 0),
      wins: Number(outcome?.wins ?? 0),
      losses: Number(outcome?.losses ?? 0),
      forfeitLosses: Number(outcome?.forfeitLosses ?? 0),
      pointsFor: Number(outcome?.pointsFor ?? 0),
      pointsAgainst: Number(outcome?.pointsAgainst ?? 0),
    },
    rowToCounters(box),
    Number(box?.gamesPlayed ?? 0),
  );

  const byCategory = new Map<string, TeamTopPlayerHighlight>();
  for (const row of topRows) {
    byCategory.set(row.category, {
      userId: Number(row.userId),
      fullName: row.fullName,
      photoUrl: getPublicFileUrl(row.rawPhoto, baseUrl),
      gamesPlayed: Number(row.gp),
      perGameValue: round1(Number(row.perGameVal)),
      totalValue: Number(row.totalVal),
    });
  }

  return {
    summary,
    topPlayers: {
      topScorer: byCategory.get("SCORER") ?? null,
      topRebounder: byCategory.get("REBOUNDER") ?? null,
      topAssister: byCategory.get("ASSISTER") ?? null,
      topEff: byCategory.get("EFF") ?? null,
    },
  };
}

export async function querySinglePlayerStats(
  userId: number,
  scope: ReportScopeFilter = {},
): Promise<PlayerAggregateStats> {
  const scopeSql = buildScopeSql(scope);

  const rows = await prisma.$queryRaw<RawStatTotalsRow[]>`
    SELECT
      COUNT(DISTINCT pgs.game_id) AS gamesPlayed,
      COALESCE(SUM(CASE WHEN pgs.is_starter = 1 THEN 1 ELSE 0 END), 0) AS gamesStarted,
      COALESCE(SUM(pgs.fg2m), 0) AS fg2m,
      COALESCE(SUM(pgs.fg2a), 0) AS fg2a,
      COALESCE(SUM(pgs.fg3m), 0) AS fg3m,
      COALESCE(SUM(pgs.fg3a), 0) AS fg3a,
      COALESCE(SUM(pgs.ftm), 0) AS ftm,
      COALESCE(SUM(pgs.fta), 0) AS fta,
      COALESCE(SUM(pgs.orb), 0) AS orb,
      COALESCE(SUM(pgs.drb), 0) AS drb,
      COALESCE(SUM(pgs.ast), 0) AS ast,
      COALESCE(SUM(pgs.stl), 0) AS stl,
      COALESCE(SUM(pgs.blk), 0) AS blk,
      COALESCE(SUM(pgs.tov), 0) AS tov,
      COALESCE(SUM(pgs.pf), 0) AS pf
    FROM league_team_members ltm
    INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
    INNER JOIN player_game_stats pgs ON pgs.league_team_member_id = ltm.id
    INNER JOIN games g ON g.id = pgs.game_id
    INNER JOIN league_editions le ON le.id = g.league_edition_id
    INNER JOIN organizers orgz ON orgz.id = le.organizer_id
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    WHERE ltm.user_id = ${userId}
      AND ltm.status = 'ACTIVE'
      AND lt.status = 'ACTIVE'
      AND g.status = 'FINISHED'
      AND g.result_type = 'NORMAL'
      AND ${PUBLIC_GAME_SQL}
      AND ${PLAYER_APPEARED_SQL}
      ${scopeSql}
  `;

  const row = rows[0];
  return buildPlayerStatsSummary(
    rowToCounters(row),
    Number(row?.gamesPlayed ?? 0),
    Number(row?.gamesStarted ?? 0),
  );
}

interface RawPlayerGameLogRow {
  gameId: number;
  leagueEditionId: number;
  scheduledDate: Date | null;
  scheduledTime: string | null;
  homeScore: number | null;
  awayScore: number | null;
  isHome: number;
  teamId: number;
  teamName: string;
  teamLogoUrl: string | null;
  oppTeamId: number;
  oppTeamName: string;
  oppTeamLogoUrl: string | null;
  seriesId: number;
  seriesName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
  isStarter: number | boolean;
  fg2m: number;
  fg2a: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  orb: number;
  drb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
}

export async function queryPlayerGameLog(
  userId: number,
  scope: ReportScopeFilter = {},
  pagination: { page: number; pageSize: number } = { page: 1, pageSize: 20 },
  options: { includeDraftAndInactive?: boolean } = {},
): Promise<{
  items: PlayerGameLogItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const scopeSql = buildScopeSql(scope);
  const playerTeamClauses: Prisma.Sql[] = [];
  if (scope.organizationId !== undefined) {
    playerTeamClauses.push(
      Prisma.sql`AND my_t.organization_id = ${scope.organizationId}`,
    );
  }
  if (scope.teamId !== undefined) {
    playerTeamClauses.push(Prisma.sql`AND my_t.id = ${scope.teamId}`);
  }
  const playerTeamScopeSql =
    playerTeamClauses.length > 0
      ? Prisma.join(playerTeamClauses, " ")
      : Prisma.empty;
  const visibilitySql = options.includeDraftAndInactive
    ? Prisma.empty
    : Prisma.sql`AND ${PUBLIC_GAME_SQL}`;
  const offset = (pagination.page - 1) * pagination.pageSize;
  const baseUrl = process.env.BASE_URL;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawPlayerGameLogRow[]>`
      SELECT
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.scheduled_date AS scheduledDate,
        g.scheduled_time AS scheduledTime,
        g.home_score AS homeScore,
        g.away_score AS awayScore,
        CASE WHEN g.home_league_team_id = pgs.league_team_id THEN 1 ELSE 0 END AS isHome,
        my_t.id AS teamId,
        my_t.name AS teamName,
        my_t.logo_url AS teamLogoUrl,
        opp_t.id AS oppTeamId,
        opp_t.name AS oppTeamName,
        opp_t.logo_url AS oppTeamLogoUrl,
        ls.id AS seriesId,
        ls.name AS seriesName,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        s.id AS seasonId,
        s.name AS seasonName,
        pgs.is_starter AS isStarter,
        pgs.fg2m,
        pgs.fg2a,
        pgs.fg3m,
        pgs.fg3a,
        pgs.ftm,
        pgs.fta,
        pgs.orb,
        pgs.drb,
        pgs.ast,
        pgs.stl,
        pgs.blk,
        pgs.tov,
        pgs.pf
      FROM league_team_members ltm
      INNER JOIN league_teams my_lt ON my_lt.id = ltm.league_team_id
      INNER JOIN teams my_t ON my_t.id = my_lt.team_id
      INNER JOIN player_game_stats pgs ON pgs.league_team_member_id = ltm.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_teams opp_lt ON opp_lt.id = CASE
        WHEN g.home_league_team_id = pgs.league_team_id THEN g.away_league_team_id
        ELSE g.home_league_team_id
      END
      INNER JOIN teams opp_t ON opp_t.id = opp_lt.team_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN organizers orgz ON orgz.id = le.organizer_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE ltm.user_id = ${userId}
        AND ltm.status = 'ACTIVE'
        AND my_lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        ${visibilitySql}
        AND ${PLAYER_APPEARED_SQL}
        ${playerTeamScopeSql}
        ${scopeSql}
      ORDER BY (g.scheduled_date IS NULL) ASC, g.scheduled_date DESC, (g.scheduled_time IS NULL) ASC, g.scheduled_time DESC, g.id DESC
      LIMIT ${pagination.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM league_team_members ltm
      INNER JOIN league_teams my_lt ON my_lt.id = ltm.league_team_id
      INNER JOIN teams my_t ON my_t.id = my_lt.team_id
      INNER JOIN player_game_stats pgs ON pgs.league_team_member_id = ltm.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN organizers orgz ON orgz.id = le.organizer_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE ltm.user_id = ${userId}
        AND ltm.status = 'ACTIVE'
        AND my_lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        ${visibilitySql}
        AND ${PLAYER_APPEARED_SQL}
        ${playerTeamScopeSql}
        ${scopeSql}
    `,
  ]);

  const items: PlayerGameLogItem[] = rows.map((r) => {
    const isHome = Number(r.isHome) === 1;
    const teamScore = isHome ? r.homeScore : r.awayScore;
    const opponentScore = isHome ? r.awayScore : r.homeScore;
    let result: "W" | "L" | null = null;
    if (teamScore !== null && opponentScore !== null && teamScore !== opponentScore) {
      result = teamScore > opponentScore ? "W" : "L";
    }
    return {
      gameId: Number(r.gameId),
      leagueEditionId: Number(r.leagueEditionId),
      scheduledDate: gregorianToJalali(r.scheduledDate),
      scheduledTime: r.scheduledTime,
      team: {
        id: Number(r.teamId),
        name: r.teamName,
        logoUrl: getPublicFileUrl(r.teamLogoUrl, baseUrl),
      },
      opponent: {
        id: Number(r.oppTeamId),
        name: r.oppTeamName,
        logoUrl: getPublicFileUrl(r.oppTeamLogoUrl, baseUrl),
      },
      isHome,
      teamScore,
      opponentScore,
      result,
      league: {
        seriesId: Number(r.seriesId),
        seriesName: r.seriesName,
        editionId: Number(r.leagueEditionId),
        ageCategory: {
          id: Number(r.ageCategoryId),
          name: r.ageCategoryName,
        },
        season: {
          id: Number(r.seasonId),
          name: r.seasonName,
        },
      },
      isStarter: Boolean(r.isStarter),
      stats: computeDerivedStats({
        fg2m: Number(r.fg2m),
        fg2a: Number(r.fg2a),
        fg3m: Number(r.fg3m),
        fg3a: Number(r.fg3a),
        ftm: Number(r.ftm),
        fta: Number(r.fta),
        orb: Number(r.orb),
        drb: Number(r.drb),
        ast: Number(r.ast),
        stl: Number(r.stl),
        blk: Number(r.blk),
        tov: Number(r.tov),
        pf: Number(r.pf),
      }),
    };
  });

  return {
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
  };
}

interface RawHomeLeaderRow {
  category: string;
  userId: number;
  fullName: string;
  rawPhoto: string | null;
  gp: bigint | number;
  perGameVal: number | string;
}

export async function queryHomeTopLeaders(options: {
  season?: { id: number; name: string } | null;
  scope?: ReportScopeFilter;
  period?: { dateFrom: string | null; dateTo: string | null } | null;
}): Promise<HomeTopLeadersResult> {
  const season = options.season ?? null;
  const period = options.period ?? null;
  const scope: ReportScopeFilter = {
    ...(options.scope ?? {}),
    ...(season && options.scope?.seasonId === undefined
      ? { seasonId: season.id }
      : {}),
  };
  const scopeSql = buildScopeSql(scope);
  const baseUrl = process.env.BASE_URL;

  const rows = await prisma.$queryRaw<RawHomeLeaderRow[]>`
    WITH player_agg AS (
      SELECT
        u.id AS userId,
        MAX(u.full_name) AS fullName,
        MAX(COALESCE(p.photo_url, u.avatar_url)) AS rawPhoto,
        COUNT(DISTINCT pgs.game_id) AS gp,
        SUM(${EFF_ROW_EXPR}) / COUNT(DISTINCT pgs.game_id) AS avgEff,
        SUM(pgs.points) / COUNT(DISTINCT pgs.game_id) AS avgPts,
        SUM(pgs.orb + pgs.drb) / COUNT(DISTINCT pgs.game_id) AS avgTrb,
        SUM(pgs.ast) / COUNT(DISTINCT pgs.game_id) AS avgAst
      FROM player_game_stats pgs
      INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
      INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
      INNER JOIN teams t ON t.id = lt.team_id
      INNER JOIN organizations o ON o.id = t.organization_id
      INNER JOIN users u ON u.id = ltm.user_id
      LEFT JOIN players p ON p.user_id = u.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN organizers orgz ON orgz.id = le.organizer_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE u.status = 'ACTIVE'
        AND t.status = 'ACTIVE'
        AND o.status = 'ACTIVE'
        AND lt.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        AND ${PLAYER_APPEARED_SQL}
        ${scopeSql}
      GROUP BY u.id
      HAVING gp >= 1
    ),
    ranked AS (
      SELECT 'EFF' AS category, userId, fullName, rawPhoto, gp, avgEff AS perGameVal,
             ROW_NUMBER() OVER (ORDER BY avgEff DESC, gp DESC, userId ASC) AS rn
      FROM player_agg
      UNION ALL
      SELECT 'PPG' AS category, userId, fullName, rawPhoto, gp, avgPts AS perGameVal,
             ROW_NUMBER() OVER (ORDER BY avgPts DESC, gp DESC, userId ASC) AS rn
      FROM player_agg
      UNION ALL
      SELECT 'RPG' AS category, userId, fullName, rawPhoto, gp, avgTrb AS perGameVal,
             ROW_NUMBER() OVER (ORDER BY avgTrb DESC, gp DESC, userId ASC) AS rn
      FROM player_agg
      UNION ALL
      SELECT 'APG' AS category, userId, fullName, rawPhoto, gp, avgAst AS perGameVal,
             ROW_NUMBER() OVER (ORDER BY avgAst DESC, gp DESC, userId ASC) AS rn
      FROM player_agg
    )
    SELECT category, userId, fullName, rawPhoto, gp, perGameVal
    FROM ranked
    WHERE rn = 1
  `;

  if (rows.length === 0) {
    return {
      season,
      period,
      topEff: null,
      topScorer: null,
      topRebounder: null,
      topAssister: null,
    };
  }

  const leaderUserIds = [...new Set(rows.map((r) => Number(r.userId)))];
  const membershipRows = await prisma.teamMember.findMany({
    where: {
      userId: { in: leaderUserIds },
      status: "ACTIVE",
      role: "PLAYER",
      team: { status: "ACTIVE", organization: { status: "ACTIVE" } },
    },
    orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
    select: {
      userId: true,
      team: { select: { id: true, name: true, logoUrl: true } },
    },
  });

  const teamByUserId = new Map<
    number,
    { id: number; name: string; logoUrl: string | null }
  >();
  for (const m of membershipRows) {
    if (!teamByUserId.has(m.userId)) {
      teamByUserId.set(m.userId, {
        id: m.team.id,
        name: m.team.name,
        logoUrl: getPublicFileUrl(m.team.logoUrl, baseUrl),
      });
    }
  }

  const byCategory = new Map<string, HomeLeaderHighlight>();
  for (const r of rows) {
    const uid = Number(r.userId);
    byCategory.set(r.category, {
      userId: uid,
      fullName: r.fullName,
      photoUrl: getPublicFileUrl(r.rawPhoto, baseUrl),
      team: teamByUserId.get(uid) ?? null,
      gamesPlayed: Number(r.gp),
      value: round1(Number(r.perGameVal)),
    });
  }

  return {
    season,
    period,
    topEff: byCategory.get("EFF") ?? null,
    topScorer: byCategory.get("PPG") ?? null,
    topRebounder: byCategory.get("RPG") ?? null,
    topAssister: byCategory.get("APG") ?? null,
  };
}

interface RawPublicPlayerLeaderRow extends RawStatTotalsRow {
  userId: number;
  fullName: string;
  rawPhoto: string | null;
}

const PLAYER_LEADER_ORDER_SQL: Record<PublicPlayerLeaderMetric, Prisma.Sql> = {
  eff: Prisma.sql`(SUM(${EFF_ROW_EXPR}) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  ppg: Prisma.sql`(SUM(pgs.points) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  rpg: Prisma.sql`(SUM(pgs.orb + pgs.drb) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  apg: Prisma.sql`(SUM(pgs.ast) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  spg: Prisma.sql`(SUM(pgs.stl) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  bpg: Prisma.sql`(SUM(pgs.blk) / COUNT(DISTINCT pgs.game_id)) DESC, gp DESC, u.id ASC`,
  fgPct: Prisma.sql`((SUM(pgs.fg2m) + SUM(pgs.fg3m)) / NULLIF(SUM(pgs.fg2a) + SUM(pgs.fg3a), 0)) DESC, (SUM(pgs.fg2a) + SUM(pgs.fg3a)) DESC, gp DESC, u.id ASC`,
  fg3Pct: Prisma.sql`(SUM(pgs.fg3m) / NULLIF(SUM(pgs.fg3a), 0)) DESC, SUM(pgs.fg3a) DESC, gp DESC, u.id ASC`,
  ftPct: Prisma.sql`(SUM(pgs.ftm) / NULLIF(SUM(pgs.fta), 0)) DESC, SUM(pgs.fta) DESC, gp DESC, u.id ASC`,
};

function defaultMinAttemptsForMetric(metric: PublicPlayerLeaderMetric): number {
  if (metric === "fgPct") return 5;
  if (metric === "fg3Pct") return 3;
  if (metric === "ftPct") return 3;
  return 0;
}

function pickPlayerMetricValue(
  metric: PublicPlayerLeaderMetric,
  summary: PlayerAggregateStats,
): number {
  switch (metric) {
    case "eff":
      return summary.perGame.eff;
    case "ppg":
      return summary.perGame.points;
    case "rpg":
      return summary.perGame.trb;
    case "apg":
      return summary.perGame.ast;
    case "spg":
      return summary.perGame.stl;
    case "bpg":
      return summary.perGame.blk;
    case "fgPct":
      return summary.totals.fgPct ?? 0;
    case "fg3Pct":
      return summary.totals.fg3Pct ?? 0;
    case "ftPct":
      return summary.totals.ftPct ?? 0;
  }
}

export async function queryPublicPlayerLeaders(params: {
  scope: ReportScopeFilter;
  metric: PublicPlayerLeaderMetric;
  minGames: number;
  minAttempts?: number;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<{
  items: PlayerLeaderItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(params.scope);
  const trimmedSearch = params.search?.trim();
  const searchSql = trimmedSearch
    ? Prisma.sql`AND u.full_name LIKE ${escapeLike(trimmedSearch)} ESCAPE '|'`
    : Prisma.empty;
  const offset = (params.page - 1) * params.pageSize;
  const orderSql = PLAYER_LEADER_ORDER_SQL[params.metric];
  const minAtt =
    params.minAttempts !== undefined
      ? params.minAttempts
      : defaultMinAttemptsForMetric(params.metric);

  let havingExtraSql = Prisma.empty;
  if (params.metric === "fgPct") {
    const threshold = Math.max(1, minAtt);
    havingExtraSql = Prisma.sql`AND (SUM(pgs.fg2a) + SUM(pgs.fg3a)) >= ${threshold}`;
  } else if (params.metric === "fg3Pct") {
    const threshold = Math.max(1, minAtt);
    havingExtraSql = Prisma.sql`AND SUM(pgs.fg3a) >= ${threshold}`;
  } else if (params.metric === "ftPct") {
    const threshold = Math.max(1, minAtt);
    havingExtraSql = Prisma.sql`AND SUM(pgs.fta) >= ${threshold}`;
  }

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawPublicPlayerLeaderRow[]>`
      SELECT
        u.id AS userId,
        MAX(u.full_name) AS fullName,
        MAX(COALESCE(p.photo_url, u.avatar_url)) AS rawPhoto,
        COUNT(DISTINCT pgs.game_id) AS gp,
        COUNT(DISTINCT pgs.game_id) AS gamesPlayed,
        COALESCE(SUM(CASE WHEN pgs.is_starter = 1 THEN 1 ELSE 0 END), 0) AS gamesStarted,
        COALESCE(SUM(pgs.fg2m), 0) AS fg2m,
        COALESCE(SUM(pgs.fg2a), 0) AS fg2a,
        COALESCE(SUM(pgs.fg3m), 0) AS fg3m,
        COALESCE(SUM(pgs.fg3a), 0) AS fg3a,
        COALESCE(SUM(pgs.ftm), 0) AS ftm,
        COALESCE(SUM(pgs.fta), 0) AS fta,
        COALESCE(SUM(pgs.orb), 0) AS orb,
        COALESCE(SUM(pgs.drb), 0) AS drb,
        COALESCE(SUM(pgs.ast), 0) AS ast,
        COALESCE(SUM(pgs.stl), 0) AS stl,
        COALESCE(SUM(pgs.blk), 0) AS blk,
        COALESCE(SUM(pgs.tov), 0) AS tov,
        COALESCE(SUM(pgs.pf), 0) AS pf
      FROM player_game_stats pgs
      INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
      INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
      INNER JOIN teams t ON t.id = lt.team_id
      INNER JOIN organizations o ON o.id = t.organization_id
      INNER JOIN users u ON u.id = ltm.user_id
      LEFT JOIN players p ON p.user_id = u.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN organizers orgz ON orgz.id = le.organizer_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE u.status = 'ACTIVE'
        AND t.status = 'ACTIVE'
        AND o.status = 'ACTIVE'
        AND lt.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        AND ${PLAYER_APPEARED_SQL}
        ${scopeSql}
        ${searchSql}
      GROUP BY u.id
      HAVING gp >= ${params.minGames}
        ${havingExtraSql}
      ORDER BY ${orderSql}
      LIMIT ${params.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM (
        SELECT
          u.id AS userId,
          COUNT(DISTINCT pgs.game_id) AS gp
        FROM player_game_stats pgs
        INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
        INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
        INNER JOIN teams t ON t.id = lt.team_id
        INNER JOIN organizations o ON o.id = t.organization_id
        INNER JOIN users u ON u.id = ltm.user_id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE u.status = 'ACTIVE'
          AND t.status = 'ACTIVE'
          AND o.status = 'ACTIVE'
          AND lt.status = 'ACTIVE'
          AND ltm.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ${PUBLIC_GAME_SQL}
          AND ${PLAYER_APPEARED_SQL}
          ${scopeSql}
          ${searchSql}
        GROUP BY u.id
        HAVING gp >= ${params.minGames}
          ${havingExtraSql}
      ) grouped_players
    `,
  ]);

  const userIds = rows.map((r) => Number(r.userId));
  const teamByUserId = new Map<
    number,
    {
      id: number;
      name: string;
      logoUrl: string | null;
      organization: { id: number; name: string };
    }
  >();

  if (userIds.length > 0) {
    const memberships = await prisma.teamMember.findMany({
      where: {
        userId: { in: userIds },
        status: "ACTIVE",
        role: "PLAYER",
        team: { status: "ACTIVE", organization: { status: "ACTIVE" } },
      },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      select: {
        userId: true,
        team: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            organization: { select: { id: true, name: true } },
          },
        },
      },
    });
    for (const m of memberships) {
      if (!teamByUserId.has(m.userId)) {
        teamByUserId.set(m.userId, {
          id: m.team.id,
          name: m.team.name,
          logoUrl: getPublicFileUrl(m.team.logoUrl, baseUrl),
          organization: m.team.organization,
        });
      }
    }
  }

  const items: PlayerLeaderItem[] = rows.map((r, idx) => {
    const uid = Number(r.userId);
    const summary = buildPlayerStatsSummary(
      rowToCounters(r),
      Number(r.gamesPlayed),
      Number(r.gamesStarted ?? 0),
    );
    return {
      rank: offset + idx + 1,
      userId: uid,
      fullName: r.fullName,
      photoUrl: getPublicFileUrl(r.rawPhoto, baseUrl),
      team: teamByUserId.get(uid) ?? null,
      gamesPlayed: summary.gamesPlayed,
      gamesStarted: summary.gamesStarted,
      metricValue: pickPlayerMetricValue(params.metric, summary),
      perGame: summary.perGame,
      totals: summary.totals,
    };
  });

  return {
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: params.page,
    pageSize: params.pageSize,
  };
}

interface RawPublicTeamLeaderRow extends RawStatTotalsRow {
  teamId: number;
  teamName: string;
  teamLogoUrl: string | null;
  orgId: number;
  orgName: string;
  ageCategoryId: number | null;
  ageCategoryName: string | null;
  outcomeGames: bigint | number;
  wins: bigint | number;
  losses: bigint | number;
  forfeitLosses: bigint | number;
  pointsFor: bigint | number;
  pointsAgainst: bigint | number;
  boxScoreGames: bigint | number;
}

const TEAM_LEADER_ORDER_SQL: Record<PublicTeamLeaderMetric, Prisma.Sql> = {
  winPct: Prisma.sql`(tout.wins / NULLIF(tout.gamesPlayed, 0)) DESC, tout.wins DESC, ((tout.pointsFor - tout.pointsAgainst) / NULLIF(tout.gamesPlayed, 0)) DESC, t.id ASC`,
  ppgFor: Prisma.sql`(tout.pointsFor / NULLIF(tout.gamesPlayed, 0)) DESC, tout.wins DESC, t.id ASC`,
  ppgAgainst: Prisma.sql`(tout.pointsAgainst / NULLIF(tout.gamesPlayed, 0)) ASC, tout.wins DESC, t.id ASC`,
  pointDiff: Prisma.sql`((tout.pointsFor - tout.pointsAgainst) / NULLIF(tout.gamesPlayed, 0)) DESC, tout.wins DESC, t.id ASC`,
  trb: Prisma.sql`((COALESCE(tb.orb, 0) + COALESCE(tb.drb, 0)) / NULLIF(tb.boxScoreGames, 0)) DESC, tout.wins DESC, t.id ASC`,
  ast: Prisma.sql`(COALESCE(tb.ast, 0) / NULLIF(tb.boxScoreGames, 0)) DESC, tout.wins DESC, t.id ASC`,
  fgPct: Prisma.sql`((COALESCE(tb.fg2m, 0) + COALESCE(tb.fg3m, 0)) / NULLIF(COALESCE(tb.fg2a, 0) + COALESCE(tb.fg3a, 0), 0)) DESC, (COALESCE(tb.fg2a, 0) + COALESCE(tb.fg3a, 0)) DESC, t.id ASC`,
  fg3Pct: Prisma.sql`(COALESCE(tb.fg3m, 0) / NULLIF(COALESCE(tb.fg3a, 0), 0)) DESC, COALESCE(tb.fg3a, 0) DESC, t.id ASC`,
};

function pickTeamMetricValue(
  metric: PublicTeamLeaderMetric,
  summary: ReturnType<typeof buildTeamStatsSummary>,
): number {
  switch (metric) {
    case "winPct":
      return summary.winPct ?? 0;
    case "ppgFor":
      return summary.ppgFor;
    case "ppgAgainst":
      return summary.ppgAgainst;
    case "pointDiff":
      return summary.pointDiff;
    case "trb":
      return summary.perGame.trb;
    case "ast":
      return summary.perGame.ast;
    case "fgPct":
      return summary.totals.fgPct ?? 0;
    case "fg3Pct":
      return summary.totals.fg3Pct ?? 0;
  }
}

export async function queryPublicTeamLeaders(params: {
  scope: ReportScopeFilter;
  metric: PublicTeamLeaderMetric;
  minGames: number;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<{
  items: TeamLeaderItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(params.scope);
  const trimmedSearch = params.search?.trim();
  const searchSql = trimmedSearch
    ? Prisma.sql`AND (t.name LIKE ${escapeLike(trimmedSearch)} ESCAPE '|' OR o.name LIKE ${escapeLike(trimmedSearch)} ESCAPE '|')`
    : Prisma.empty;
  const offset = (params.page - 1) * params.pageSize;
  const orderSql = TEAM_LEADER_ORDER_SQL[params.metric];

  let extraFilterSql = Prisma.empty;
  if (params.metric === "trb" || params.metric === "ast") {
    extraFilterSql = Prisma.sql`AND COALESCE(tb.boxScoreGames, 0) >= 1`;
  } else if (params.metric === "fgPct") {
    extraFilterSql = Prisma.sql`AND COALESCE(tb.boxScoreGames, 0) >= 1 AND (COALESCE(tb.fg2a, 0) + COALESCE(tb.fg3a, 0)) > 0`;
  } else if (params.metric === "fg3Pct") {
    extraFilterSql = Prisma.sql`AND COALESCE(tb.boxScoreGames, 0) >= 1 AND COALESCE(tb.fg3a, 0) > 0`;
  }

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawPublicTeamLeaderRow[]>`
      WITH team_outcomes AS (
        SELECT
          teamId,
          COUNT(*) AS gamesPlayed,
          COALESCE(SUM(isWin), 0) AS wins,
          COALESCE(SUM(isLoss), 0) AS losses,
          COALESCE(SUM(isForfeitLoss), 0) AS forfeitLosses,
          COALESCE(SUM(pointsFor), 0) AS pointsFor,
          COALESCE(SUM(pointsAgainst), 0) AS pointsAgainst
        FROM (
          SELECT
            lt.team_id AS teamId,
            COALESCE(g.home_score, 0) AS pointsFor,
            COALESCE(g.away_score, 0) AS pointsAgainst,
            CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS isWin,
            CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS isLoss,
            CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS isForfeitLoss
          FROM league_teams lt
          INNER JOIN games g ON g.home_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN organizers orgz ON orgz.id = le.organizer_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            AND ${PUBLIC_GAME_SQL}
            ${scopeSql}
          UNION ALL
          SELECT
            lt.team_id AS teamId,
            COALESCE(g.away_score, 0) AS pointsFor,
            COALESCE(g.home_score, 0) AS pointsAgainst,
            CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS isWin,
            CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS isLoss,
            CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS isForfeitLoss
          FROM league_teams lt
          INNER JOIN games g ON g.away_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN organizers orgz ON orgz.id = le.organizer_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            AND ${PUBLIC_GAME_SQL}
            ${scopeSql}
        ) raw_team_games
        GROUP BY teamId
      ),
      team_box AS (
        SELECT
          lt.team_id AS teamId,
          COUNT(DISTINCT CASE WHEN ${PLAYER_APPEARED_SQL} THEN pgs.game_id END) AS boxScoreGames,
          COALESCE(SUM(pgs.fg2m), 0) AS fg2m,
          COALESCE(SUM(pgs.fg2a), 0) AS fg2a,
          COALESCE(SUM(pgs.fg3m), 0) AS fg3m,
          COALESCE(SUM(pgs.fg3a), 0) AS fg3a,
          COALESCE(SUM(pgs.ftm), 0) AS ftm,
          COALESCE(SUM(pgs.fta), 0) AS fta,
          COALESCE(SUM(pgs.orb), 0) AS orb,
          COALESCE(SUM(pgs.drb), 0) AS drb,
          COALESCE(SUM(pgs.ast), 0) AS ast,
          COALESCE(SUM(pgs.stl), 0) AS stl,
          COALESCE(SUM(pgs.blk), 0) AS blk,
          COALESCE(SUM(pgs.tov), 0) AS tov,
          COALESCE(SUM(pgs.pf), 0) AS pf
        FROM league_teams lt
        INNER JOIN player_game_stats pgs ON pgs.league_team_id = lt.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ${PUBLIC_GAME_SQL}
          ${scopeSql}
        GROUP BY lt.team_id
      )
      SELECT
        t.id AS teamId,
        t.name AS teamName,
        t.logo_url AS teamLogoUrl,
        o.id AS orgId,
        o.name AS orgName,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        tout.gamesPlayed AS outcomeGames,
        tout.wins,
        tout.losses,
        tout.forfeitLosses,
        tout.pointsFor,
        tout.pointsAgainst,
        COALESCE(tb.boxScoreGames, 0) AS boxScoreGames,
        COALESCE(tb.boxScoreGames, 0) AS gamesPlayed,
        COALESCE(tb.fg2m, 0) AS fg2m,
        COALESCE(tb.fg2a, 0) AS fg2a,
        COALESCE(tb.fg3m, 0) AS fg3m,
        COALESCE(tb.fg3a, 0) AS fg3a,
        COALESCE(tb.ftm, 0) AS ftm,
        COALESCE(tb.fta, 0) AS fta,
        COALESCE(tb.orb, 0) AS orb,
        COALESCE(tb.drb, 0) AS drb,
        COALESCE(tb.ast, 0) AS ast,
        COALESCE(tb.stl, 0) AS stl,
        COALESCE(tb.blk, 0) AS blk,
        COALESCE(tb.tov, 0) AS tov,
        COALESCE(tb.pf, 0) AS pf
      FROM team_outcomes tout
      INNER JOIN teams t ON t.id = tout.teamId
      INNER JOIN organizations o ON o.id = t.organization_id
      LEFT JOIN age_categories ac ON ac.id = t.age_category_id
      LEFT JOIN team_box tb ON tb.teamId = t.id
      WHERE t.status = 'ACTIVE'
        AND o.status = 'ACTIVE'
        AND tout.gamesPlayed >= ${params.minGames}
        ${extraFilterSql}
        ${searchSql}
      ORDER BY ${orderSql}
      LIMIT ${params.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      WITH team_outcomes AS (
        SELECT
          teamId,
          COUNT(*) AS gamesPlayed
        FROM (
          SELECT lt.team_id AS teamId
          FROM league_teams lt
          INNER JOIN games g ON g.home_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN organizers orgz ON orgz.id = le.organizer_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            AND ${PUBLIC_GAME_SQL}
            ${scopeSql}
          UNION ALL
          SELECT lt.team_id AS teamId
          FROM league_teams lt
          INNER JOIN games g ON g.away_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN organizers orgz ON orgz.id = le.organizer_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            AND ${PUBLIC_GAME_SQL}
            ${scopeSql}
        ) raw_team_games
        GROUP BY teamId
      ),
      team_box AS (
        SELECT
          lt.team_id AS teamId,
          COUNT(DISTINCT CASE WHEN ${PLAYER_APPEARED_SQL} THEN pgs.game_id END) AS boxScoreGames,
          COALESCE(SUM(pgs.fg2a), 0) AS fg2a,
          COALESCE(SUM(pgs.fg3a), 0) AS fg3a
        FROM league_teams lt
        INNER JOIN player_game_stats pgs ON pgs.league_team_id = lt.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ${PUBLIC_GAME_SQL}
          ${scopeSql}
        GROUP BY lt.team_id
      )
      SELECT COUNT(*) AS total
      FROM team_outcomes tout
      INNER JOIN teams t ON t.id = tout.teamId
      INNER JOIN organizations o ON o.id = t.organization_id
      LEFT JOIN team_box tb ON tb.teamId = t.id
      WHERE t.status = 'ACTIVE'
        AND o.status = 'ACTIVE'
        AND tout.gamesPlayed >= ${params.minGames}
        ${extraFilterSql}
        ${searchSql}
    `,
  ]);

  const items: TeamLeaderItem[] = rows.map((r, idx) => {
    const summary = buildTeamStatsSummary(
      {
        gamesPlayed: Number(r.outcomeGames),
        wins: Number(r.wins),
        losses: Number(r.losses),
        forfeitLosses: Number(r.forfeitLosses),
        pointsFor: Number(r.pointsFor),
        pointsAgainst: Number(r.pointsAgainst),
      },
      rowToCounters(r),
      Number(r.boxScoreGames),
    );

    return {
      rank: offset + idx + 1,
      teamId: Number(r.teamId),
      name: r.teamName,
      logoUrl: getPublicFileUrl(r.teamLogoUrl, baseUrl),
      organization: {
        id: Number(r.orgId),
        name: r.orgName,
      },
      ageCategory:
        r.ageCategoryId !== null
          ? { id: Number(r.ageCategoryId), name: r.ageCategoryName ?? "" }
          : null,
      metricValue: pickTeamMetricValue(params.metric, summary),
      summary,
    };
  });

  return {
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: params.page,
    pageSize: params.pageSize,
  };
}

interface RawSingleGamePlayerRecordRow {
  recordType: string;
  userId: number;
  fullName: string;
  rawPhoto: string | null;
  teamId: number;
  teamName: string;
  teamLogoUrl: string | null;
  oppTeamId: number;
  oppTeamName: string;
  oppTeamLogoUrl: string | null;
  gameId: number;
  leagueEditionId: number;
  scheduledDate: Date | null;
  seriesId: number;
  seriesName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
  val: bigint | number;
}

interface RawSingleGameMatchRecordRow {
  recordType: string;
  gameId: number;
  leagueEditionId: number;
  scheduledDate: Date | null;
  scheduledTime: string | null;
  homeTeamId: number;
  homeTeamName: string;
  homeTeamLogoUrl: string | null;
  awayTeamId: number;
  awayTeamName: string;
  awayTeamLogoUrl: string | null;
  homeScore: number;
  awayScore: number;
  totalPoints: bigint | number;
  margin: bigint | number;
  seriesId: number;
  seriesName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
}

interface RawSingleGameTeamRecordRow {
  teamId: number;
  teamName: string;
  teamLogoUrl: string | null;
  oppTeamId: number;
  oppTeamName: string;
  oppTeamLogoUrl: string | null;
  teamScore: number | null;
  opponentScore: number | null;
  gameId: number;
  leagueEditionId: number;
  scheduledDate: Date | null;
  seriesId: number;
  seriesName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
  val: bigint | number;
}

export async function querySingleGameRecords(
  scope: ReportScopeFilter = {},
  options: { includeDraftAndInactive?: boolean } = {},
): Promise<RecordsReportResult> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(scope);
  const visibilitySql = options.includeDraftAndInactive
    ? Prisma.empty
    : Prisma.sql`AND ${PUBLIC_GAME_SQL}`;
  const activeEntitiesSql = options.includeDraftAndInactive
    ? Prisma.empty
    : Prisma.sql`AND u.status = 'ACTIVE' AND my_t.status = 'ACTIVE' AND my_o.status = 'ACTIVE'`;
  const activeTeamEntitiesSql = options.includeDraftAndInactive
    ? Prisma.empty
    : Prisma.sql`AND my_t.status = 'ACTIVE' AND my_o.status = 'ACTIVE'`;

  const [playerRows, matchRows, teamReboundRows] = await Promise.all([
    prisma.$queryRaw<RawSingleGamePlayerRecordRow[]>`
      WITH single_game_lines AS (
        SELECT
          u.id AS userId,
          u.full_name AS fullName,
          COALESCE(p.photo_url, u.avatar_url) AS rawPhoto,
          my_t.id AS teamId,
          my_t.name AS teamName,
          my_t.logo_url AS teamLogoUrl,
          opp_t.id AS oppTeamId,
          opp_t.name AS oppTeamName,
          opp_t.logo_url AS oppTeamLogoUrl,
          g.id AS gameId,
          g.league_edition_id AS leagueEditionId,
          g.scheduled_date AS scheduledDate,
          ls.id AS seriesId,
          ls.name AS seriesName,
          ac.id AS ageCategoryId,
          ac.name AS ageCategoryName,
          s.id AS seasonId,
          s.name AS seasonName,
          pgs.points AS pts,
          (pgs.orb + pgs.drb) AS trb,
          pgs.ast AS ast,
          pgs.stl AS stl,
          pgs.blk AS blk,
          pgs.fg3m AS fg3m,
          ${EFF_ROW_EXPR} AS eff
        FROM player_game_stats pgs
        INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
        INNER JOIN users u ON u.id = ltm.user_id
        LEFT JOIN players p ON p.user_id = u.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_teams my_lt ON my_lt.id = pgs.league_team_id
        INNER JOIN teams my_t ON my_t.id = my_lt.team_id
        INNER JOIN organizations my_o ON my_o.id = my_t.organization_id
        INNER JOIN league_teams opp_lt ON opp_lt.id = CASE
          WHEN g.home_league_team_id = pgs.league_team_id THEN g.away_league_team_id
          ELSE g.home_league_team_id
        END
        INNER JOIN teams opp_t ON opp_t.id = opp_lt.team_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        INNER JOIN age_categories ac ON ac.id = ls.age_category_id
        INNER JOIN seasons s ON s.id = acc.season_id
        WHERE g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ltm.status = 'ACTIVE'
          AND my_lt.status = 'ACTIVE'
          ${activeEntitiesSql}
          ${visibilitySql}
          ${scopeSql}
      ),
      ranked AS (
        SELECT 'PTS' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, pts AS val,
               ROW_NUMBER() OVER (ORDER BY pts DESC, eff DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE pts > 0
        UNION ALL
        SELECT 'REB' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, trb AS val,
               ROW_NUMBER() OVER (ORDER BY trb DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE trb > 0
        UNION ALL
        SELECT 'AST' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, ast AS val,
               ROW_NUMBER() OVER (ORDER BY ast DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE ast > 0
        UNION ALL
        SELECT 'STL' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, stl AS val,
               ROW_NUMBER() OVER (ORDER BY stl DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE stl > 0
        UNION ALL
        SELECT 'BLK' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, blk AS val,
               ROW_NUMBER() OVER (ORDER BY blk DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE blk > 0
        UNION ALL
        SELECT 'FG3M' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, fg3m AS val,
               ROW_NUMBER() OVER (ORDER BY fg3m DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE fg3m > 0
        UNION ALL
        SELECT 'EFF' AS recordType, userId, fullName, rawPhoto, teamId, teamName, teamLogoUrl, oppTeamId, oppTeamName, oppTeamLogoUrl, gameId, leagueEditionId, scheduledDate, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName, eff AS val,
               ROW_NUMBER() OVER (ORDER BY eff DESC, pts DESC, gameId DESC, userId ASC) AS rn
        FROM single_game_lines WHERE eff > 0
      )
      SELECT * FROM ranked WHERE rn = 1
    `,
    prisma.$queryRaw<RawSingleGameMatchRecordRow[]>`
      WITH match_lines AS (
        SELECT
          g.id AS gameId,
          g.league_edition_id AS leagueEditionId,
          g.scheduled_date AS scheduledDate,
          g.scheduled_time AS scheduledTime,
          ht.id AS homeTeamId,
          ht.name AS homeTeamName,
          ht.logo_url AS homeTeamLogoUrl,
          at.id AS awayTeamId,
          at.name AS awayTeamName,
          at.logo_url AS awayTeamLogoUrl,
          g.home_score AS homeScore,
          g.away_score AS awayScore,
          (g.home_score + g.away_score) AS totalPoints,
          ABS(g.home_score - g.away_score) AS margin,
          ls.id AS seriesId,
          ls.name AS seriesName,
          ac.id AS ageCategoryId,
          ac.name AS ageCategoryName,
          s.id AS seasonId,
          s.name AS seasonName
        FROM games g
        INNER JOIN league_teams hlt ON hlt.id = g.home_league_team_id
        INNER JOIN teams ht ON ht.id = hlt.team_id
        INNER JOIN league_teams alt ON alt.id = g.away_league_team_id
        INNER JOIN teams at ON at.id = alt.team_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        INNER JOIN age_categories ac ON ac.id = ls.age_category_id
        INNER JOIN seasons s ON s.id = acc.season_id
        WHERE g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND g.home_score IS NOT NULL
          AND g.away_score IS NOT NULL
          ${visibilitySql}
          ${scopeSql}
      ),
      ranked_matches AS (
        SELECT 'HIGHEST_SCORING' AS recordType, gameId, leagueEditionId, scheduledDate, scheduledTime, homeTeamId, homeTeamName, homeTeamLogoUrl, awayTeamId, awayTeamName, awayTeamLogoUrl, homeScore, awayScore, totalPoints, margin, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName,
               ROW_NUMBER() OVER (ORDER BY totalPoints DESC, gameId DESC) AS rn
        FROM match_lines
        UNION ALL
        SELECT 'CLOSEST' AS recordType, gameId, leagueEditionId, scheduledDate, scheduledTime, homeTeamId, homeTeamName, homeTeamLogoUrl, awayTeamId, awayTeamName, awayTeamLogoUrl, homeScore, awayScore, totalPoints, margin, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName,
               ROW_NUMBER() OVER (ORDER BY margin ASC, totalPoints DESC, gameId DESC) AS rn
        FROM match_lines
        UNION ALL
        SELECT 'LARGEST_MARGIN' AS recordType, gameId, leagueEditionId, scheduledDate, scheduledTime, homeTeamId, homeTeamName, homeTeamLogoUrl, awayTeamId, awayTeamName, awayTeamLogoUrl, homeScore, awayScore, totalPoints, margin, seriesId, seriesName, ageCategoryId, ageCategoryName, seasonId, seasonName,
               ROW_NUMBER() OVER (ORDER BY margin DESC, totalPoints DESC, gameId DESC) AS rn
        FROM match_lines
      )
      SELECT * FROM ranked_matches WHERE rn = 1
    `,
    prisma.$queryRaw<RawSingleGameTeamRecordRow[]>`
      SELECT
        my_t.id AS teamId,
        my_t.name AS teamName,
        my_t.logo_url AS teamLogoUrl,
        opp_t.id AS oppTeamId,
        opp_t.name AS oppTeamName,
        opp_t.logo_url AS oppTeamLogoUrl,
        CASE WHEN g.home_league_team_id = tg.leagueTeamId THEN g.home_score ELSE g.away_score END AS teamScore,
        CASE WHEN g.home_league_team_id = tg.leagueTeamId THEN g.away_score ELSE g.home_score END AS opponentScore,
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.scheduled_date AS scheduledDate,
        ls.id AS seriesId,
        ls.name AS seriesName,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        s.id AS seasonId,
        s.name AS seasonName,
        tg.trb AS val
      FROM (
        SELECT
          pgs.game_id AS gameId,
          pgs.league_team_id AS leagueTeamId,
          SUM(pgs.orb + pgs.drb) AS trb
        FROM player_game_stats pgs
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN organizers orgz ON orgz.id = le.organizer_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          ${visibilitySql}
          ${scopeSql}
        GROUP BY pgs.game_id, pgs.league_team_id
        HAVING trb > 0
      ) tg
      INNER JOIN games g ON g.id = tg.gameId
      INNER JOIN league_teams my_lt ON my_lt.id = tg.leagueTeamId
      INNER JOIN teams my_t ON my_t.id = my_lt.team_id
      INNER JOIN organizations my_o ON my_o.id = my_t.organization_id
      INNER JOIN league_teams opp_lt ON opp_lt.id = CASE
        WHEN g.home_league_team_id = tg.leagueTeamId THEN g.away_league_team_id
        ELSE g.home_league_team_id
      END
      INNER JOIN teams opp_t ON opp_t.id = opp_lt.team_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE my_lt.status = 'ACTIVE'
        ${activeTeamEntitiesSql}
      ORDER BY tg.trb DESC, COALESCE(CASE WHEN g.home_league_team_id = tg.leagueTeamId THEN g.home_score ELSE g.away_score END, 0) DESC, g.id DESC, my_t.id ASC
      LIMIT 1
    `,
  ]);

  const playerMap = new Map<string, SingleGamePlayerRecord>();
  for (const r of playerRows) {
    playerMap.set(r.recordType, {
      userId: Number(r.userId),
      fullName: r.fullName,
      photoUrl: getPublicFileUrl(r.rawPhoto, baseUrl),
      team: {
        id: Number(r.teamId),
        name: r.teamName,
        logoUrl: getPublicFileUrl(r.teamLogoUrl, baseUrl),
      },
      opponent: {
        id: Number(r.oppTeamId),
        name: r.oppTeamName,
        logoUrl: getPublicFileUrl(r.oppTeamLogoUrl, baseUrl),
      },
      gameId: Number(r.gameId),
      leagueEditionId: Number(r.leagueEditionId),
      scheduledDate: gregorianToJalali(r.scheduledDate),
      league: {
        seriesId: Number(r.seriesId),
        seriesName: r.seriesName,
        ageCategory: {
          id: Number(r.ageCategoryId),
          name: r.ageCategoryName,
        },
        season: {
          id: Number(r.seasonId),
          name: r.seasonName,
        },
      },
      value: Number(r.val),
    });
  }

  const matchMap = new Map<string, SingleGameMatchRecord>();
  for (const r of matchRows) {
    matchMap.set(r.recordType, {
      gameId: Number(r.gameId),
      leagueEditionId: Number(r.leagueEditionId),
      scheduledDate: gregorianToJalali(r.scheduledDate),
      scheduledTime: r.scheduledTime,
      homeTeam: {
        id: Number(r.homeTeamId),
        name: r.homeTeamName,
        logoUrl: getPublicFileUrl(r.homeTeamLogoUrl, baseUrl),
      },
      awayTeam: {
        id: Number(r.awayTeamId),
        name: r.awayTeamName,
        logoUrl: getPublicFileUrl(r.awayTeamLogoUrl, baseUrl),
      },
      homeScore: Number(r.homeScore),
      awayScore: Number(r.awayScore),
      totalPoints: Number(r.totalPoints),
      margin: Number(r.margin),
      league: {
        seriesId: Number(r.seriesId),
        seriesName: r.seriesName,
        ageCategory: {
          id: Number(r.ageCategoryId),
          name: r.ageCategoryName,
        },
        season: {
          id: Number(r.seasonId),
          name: r.seasonName,
        },
      },
    });
  }

  const rawTeamReb = teamReboundRows[0];
  const mostTeamRebounds: SingleGameTeamRecord | null = rawTeamReb
    ? {
        team: {
          id: Number(rawTeamReb.teamId),
          name: rawTeamReb.teamName,
          logoUrl: getPublicFileUrl(rawTeamReb.teamLogoUrl, baseUrl),
        },
        opponent: {
          id: Number(rawTeamReb.oppTeamId),
          name: rawTeamReb.oppTeamName,
          logoUrl: getPublicFileUrl(rawTeamReb.oppTeamLogoUrl, baseUrl),
        },
        teamScore:
          rawTeamReb.teamScore !== null ? Number(rawTeamReb.teamScore) : null,
        opponentScore:
          rawTeamReb.opponentScore !== null
            ? Number(rawTeamReb.opponentScore)
            : null,
        gameId: Number(rawTeamReb.gameId),
        leagueEditionId: Number(rawTeamReb.leagueEditionId),
        scheduledDate: gregorianToJalali(rawTeamReb.scheduledDate),
        league: {
          seriesId: Number(rawTeamReb.seriesId),
          seriesName: rawTeamReb.seriesName,
          ageCategory: {
            id: Number(rawTeamReb.ageCategoryId),
            name: rawTeamReb.ageCategoryName,
          },
          season: {
            id: Number(rawTeamReb.seasonId),
            name: rawTeamReb.seasonName,
          },
        },
        value: Number(rawTeamReb.val),
      }
    : null;

  return {
    playerHighs: {
      mostPoints: playerMap.get("PTS") ?? null,
      mostRebounds: playerMap.get("REB") ?? null,
      mostAssists: playerMap.get("AST") ?? null,
      mostSteals: playerMap.get("STL") ?? null,
      mostBlocks: playerMap.get("BLK") ?? null,
      mostThreePointers: playerMap.get("FG3M") ?? null,
      highestEfficiency: playerMap.get("EFF") ?? null,
    },
    gameHighs: {
      highestScoringGame: matchMap.get("HIGHEST_SCORING") ?? null,
      closestGame: matchMap.get("CLOSEST") ?? null,
      largestMarginGame: matchMap.get("LARGEST_MARGIN") ?? null,
      mostTeamRebounds,
    },
  };
}
