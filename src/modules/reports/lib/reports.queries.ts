import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { gregorianToJalali } from "../../../utils/date.util.ts";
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
  ReportScopeFilter,
  SingleTeamStatsResult,
  TeamTopPlayerHighlight,
} from "./reports.types.ts";

const PUBLIC_GAME_SQL = Prisma.sql`
  le.status <> 'INACTIVE'
  AND ls.status = 'ACTIVE'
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

const PLAYER_APPEARED_SQL = Prisma.sql`(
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

const EFF_ROW_EXPR = Prisma.sql`(
  (pgs.points + pgs.orb + pgs.drb + pgs.ast + pgs.stl + pgs.blk) -
  (((pgs.fg2a + pgs.fg3a) - (pgs.fg2m + pgs.fg3m)) + (pgs.fta - pgs.ftm) + pgs.tov)
)`;

function buildScopeSql(scope: ReportScopeFilter): Prisma.Sql {
  const clauses: Prisma.Sql[] = [];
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
    clauses.push(Prisma.sql`AND g.scheduled_date >= ${scope.dateFrom}`);
  }
  if (scope.dateTo !== undefined) {
    clauses.push(Prisma.sql`AND g.scheduled_date <= ${scope.dateTo}`);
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
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    INNER JOIN seasons s ON s.id = acc.season_id
    INNER JOIN age_categories ac ON ac.id = ls.age_category_id
    WHERE lt.team_id = ${teamId}
      AND lt.status = 'ACTIVE'
      AND le.status <> 'INACTIVE'
      AND ls.status = 'ACTIVE'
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
    FROM team_season_members tsm
    INNER JOIN league_team_members ltm ON ltm.team_season_member_id = tsm.id
    INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
    INNER JOIN league_editions le ON le.id = lt.league_edition_id
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    INNER JOIN seasons s ON s.id = acc.season_id
    INNER JOIN age_categories ac ON ac.id = ls.age_category_id
    WHERE tsm.user_id = ${userId}
      AND tsm.status = 'ACTIVE'
      AND ltm.status = 'ACTIVE'
      AND lt.status = 'ACTIVE'
      AND le.status <> 'INACTIVE'
      AND ls.status = 'ACTIVE'
    ORDER BY s.start_date DESC, le.id DESC
  `;
  return toAvailableScopes(mapRawEditions(rows));
}

interface RawStatTotalsRow {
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

function rowToCounters(row?: RawStatTotalsRow): StatCounters {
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
        INNER JOIN team_season_members tsm ON tsm.id = ltm.team_season_member_id
        INNER JOIN users u ON u.id = tsm.user_id
        LEFT JOIN players p ON p.user_id = u.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.team_id = ${teamId}
          AND lt.status = 'ACTIVE'
          AND ltm.status = 'ACTIVE'
          AND tsm.status = 'ACTIVE'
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
    FROM team_season_members tsm
    INNER JOIN league_team_members ltm ON ltm.team_season_member_id = tsm.id
    INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
    INNER JOIN player_game_stats pgs ON pgs.league_team_member_id = ltm.id
    INNER JOIN games g ON g.id = pgs.game_id
    INNER JOIN league_editions le ON le.id = g.league_edition_id
    INNER JOIN league_series ls ON ls.id = le.series_id
    INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
    WHERE tsm.user_id = ${userId}
      AND tsm.status = 'ACTIVE'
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
): Promise<{
  items: PlayerGameLogItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const scopeSql = buildScopeSql(scope);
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
      FROM team_season_members tsm
      INNER JOIN league_team_members ltm ON ltm.team_season_member_id = tsm.id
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
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE tsm.user_id = ${userId}
        AND tsm.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND my_lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        AND ${PLAYER_APPEARED_SQL}
        ${scopeSql}
      ORDER BY (g.scheduled_date IS NULL) ASC, g.scheduled_date DESC, (g.scheduled_time IS NULL) ASC, g.scheduled_time DESC, g.id DESC
      LIMIT ${pagination.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM team_season_members tsm
      INNER JOIN league_team_members ltm ON ltm.team_season_member_id = tsm.id
      INNER JOIN league_teams my_lt ON my_lt.id = ltm.league_team_id
      INNER JOIN player_game_stats pgs ON pgs.league_team_member_id = ltm.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE tsm.user_id = ${userId}
        AND tsm.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND my_lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        AND ${PLAYER_APPEARED_SQL}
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

export async function queryHomeTopLeaders(
  season: { id: number; name: string } | null,
): Promise<HomeTopLeadersResult> {
  const seasonFilter = season
    ? Prisma.sql`AND acc.season_id = ${season.id}`
    : Prisma.empty;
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
      INNER JOIN team_season_members tsm ON tsm.id = ltm.team_season_member_id
      INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
      INNER JOIN teams t ON t.id = lt.team_id
      INNER JOIN organizations o ON o.id = t.organization_id
      INNER JOIN users u ON u.id = tsm.user_id
      LEFT JOIN players p ON p.user_id = u.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE u.status = 'ACTIVE'
        AND t.status = 'ACTIVE'
        AND o.status = 'ACTIVE'
        AND lt.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND tsm.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PUBLIC_GAME_SQL}
        AND ${PLAYER_APPEARED_SQL}
        ${seasonFilter}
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
      topEff: null,
      topScorer: null,
      topRebounder: null,
      topAssister: null,
    };
  }

  const leaderUserIds = [...new Set(rows.map((r) => Number(r.userId)))];
  const membershipRows = await prisma.teamSeasonMember.findMany({
    where: {
      userId: { in: leaderUserIds },
      status: "ACTIVE",
      role: "PLAYER",
      ...(season ? { seasonId: season.id } : {}),
      team: { status: "ACTIVE", organization: { status: "ACTIVE" } },
    },
    orderBy: [{ season: { startDate: "desc" } }, { id: "desc" }],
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
    topEff: byCategory.get("EFF") ?? null,
    topScorer: byCategory.get("PPG") ?? null,
    topRebounder: byCategory.get("RPG") ?? null,
    topAssister: byCategory.get("APG") ?? null,
  };
}
