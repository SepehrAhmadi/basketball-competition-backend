import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";
import type { PlayerPosition } from "../../../prisma/generated/prisma/enums.ts";
import { mapPlayerPositionEntries } from "../../../shared/player-positions.ts";
import AppError from "../../../utils/appError.ts";
import {
  dateDayEnd,
  dateDayStart,
  gregorianToJalali,
  tehranDayStart,
} from "../../../utils/date.util.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";
import { computePct } from "../../competition/player-stats/lib/stats.rules.ts";
import {
  buildPlayerStatsSummary,
  buildTeamStatsSummary,
  round1,
} from "./reports.rules.ts";
import {
  buildScopeSql,
  EFF_ROW_EXPR,
  escapeLike,
  PLAYER_APPEARED_SQL,
  querySingleGameRecords,
  rowToCounters,
  type RawStatTotalsRow,
} from "./reports.queries.ts";
import type {
  AdminAuditReport,
  AdminCompetitionsReport,
  AdminDashboardReport,
  AdminOrgSortField,
  AdminOrganizationReportRow,
  AdminPlayerReportRow,
  AdminPlayerSortField,
  AdminTeamDetailReport,
  AdminTeamReportRow,
  AdminTeamSortField,
  AuditForfeitItem,
  AuditGameItem,
  AuditHighFoulPlayerItem,
  AuditScoreMismatchItem,
  ReportDisplayMode,
  ReportScopeFilter,
} from "./reports.types.ts";

function getPlayerOrderExpr(
  sortBy: AdminPlayerSortField,
  mode: ReportDisplayMode,
): Prisma.Sql {
  const isPerGame = mode === "perGame";
  switch (sortBy) {
    case "eff":
      return isPerGame
        ? Prisma.sql`(SUM(${EFF_ROW_EXPR}) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(${EFF_ROW_EXPR})`;
    case "points":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.points) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.points)`;
    case "trb":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.orb + pgs.drb) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.orb + pgs.drb)`;
    case "orb":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.orb) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.orb)`;
    case "drb":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.drb) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.drb)`;
    case "ast":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.ast) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.ast)`;
    case "stl":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.stl) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.stl)`;
    case "blk":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.blk) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.blk)`;
    case "tov":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.tov) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.tov)`;
    case "pf":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.pf) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.pf)`;
    case "fgm":
      return isPerGame
        ? Prisma.sql`((SUM(pgs.fg2m) + SUM(pgs.fg3m)) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`(SUM(pgs.fg2m) + SUM(pgs.fg3m))`;
    case "fga":
      return isPerGame
        ? Prisma.sql`((SUM(pgs.fg2a) + SUM(pgs.fg3a)) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`(SUM(pgs.fg2a) + SUM(pgs.fg3a))`;
    case "fgPct":
      return Prisma.sql`((SUM(pgs.fg2m) + SUM(pgs.fg3m)) / NULLIF(SUM(pgs.fg2a) + SUM(pgs.fg3a), 0))`;
    case "fg2m":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.fg2m) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.fg2m)`;
    case "fg2a":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.fg2a) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.fg2a)`;
    case "fg2Pct":
      return Prisma.sql`(SUM(pgs.fg2m) / NULLIF(SUM(pgs.fg2a), 0))`;
    case "fg3m":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.fg3m) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.fg3m)`;
    case "fg3a":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.fg3a) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.fg3a)`;
    case "fg3Pct":
      return Prisma.sql`(SUM(pgs.fg3m) / NULLIF(SUM(pgs.fg3a), 0))`;
    case "ftm":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.ftm) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.ftm)`;
    case "fta":
      return isPerGame
        ? Prisma.sql`(SUM(pgs.fta) / COUNT(DISTINCT pgs.game_id))`
        : Prisma.sql`SUM(pgs.fta)`;
    case "ftPct":
      return Prisma.sql`(SUM(pgs.ftm) / NULLIF(SUM(pgs.fta), 0))`;
    case "gp":
      return Prisma.sql`COUNT(DISTINCT pgs.game_id)`;
    case "gs":
      return Prisma.sql`SUM(CASE WHEN pgs.is_starter = 1 THEN 1 ELSE 0 END)`;
    case "fullName":
      return Prisma.sql`MAX(u.full_name)`;
  }
}

interface RawAdminPlayerRow extends RawStatTotalsRow {
  userId: number;
  fullName: string;
  rawPhoto: string | null;
}

export async function queryAdminPlayersReport(params: {
  scope: ReportScopeFilter;
  minGames: number;
  search?: string;
  mode: ReportDisplayMode;
  sortBy: AdminPlayerSortField;
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
}): Promise<{
  items: AdminPlayerReportRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(params.scope);
  const offset = (params.page - 1) * params.pageSize;

  const orgSql =
    params.scope.organizationId !== undefined
      ? Prisma.sql`AND t.organization_id = ${params.scope.organizationId}`
      : Prisma.empty;
  const teamSql =
    params.scope.teamId !== undefined
      ? Prisma.sql`AND t.id = ${params.scope.teamId}`
      : Prisma.empty;
  const searchSql = params.search
    ? Prisma.sql`AND u.full_name LIKE ${escapeLike(params.search)} ESCAPE '|'`
    : Prisma.empty;

  const sortExpr = getPlayerOrderExpr(params.sortBy, params.mode);
  const dirSql = params.sortDir === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawAdminPlayerRow[]>`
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
      INNER JOIN users u ON u.id = ltm.user_id
      LEFT JOIN players p ON p.user_id = u.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE u.status <> 'DELETED'
        AND lt.status = 'ACTIVE'
        AND ltm.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PLAYER_APPEARED_SQL}
        ${scopeSql}
        ${orgSql}
        ${teamSql}
        ${searchSql}
      GROUP BY u.id
      HAVING gp >= ${params.minGames}
      ORDER BY (${sortExpr} IS NULL) ASC, ${sortExpr} ${dirSql}, gp DESC, u.id ASC
      LIMIT ${params.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM (
        SELECT u.id, COUNT(DISTINCT pgs.game_id) AS gp
        FROM player_game_stats pgs
        INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
        INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
        INNER JOIN teams t ON t.id = lt.team_id
        INNER JOIN users u ON u.id = ltm.user_id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE u.status <> 'DELETED'
          AND lt.status = 'ACTIVE'
          AND ltm.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND ${PLAYER_APPEARED_SQL}
          ${scopeSql}
          ${orgSql}
          ${teamSql}
          ${searchSql}
        GROUP BY u.id
        HAVING gp >= ${params.minGames}
      ) cnt_tbl
    `,
  ]);

  const userIds = rows.map((r) => Number(r.userId));
  const contextByUserId = new Map<
    number,
    {
      team: { id: number; name: string; logoUrl: string | null };
      organization: { id: number; name: string };
      ageCategory: { id: number; name: string } | null;
    }
  >();

  const positionsByUserId = new Map<number, PlayerPosition[]>();

  if (userIds.length > 0) {
    const [memberships, playerRows] = await Promise.all([
      params.scope.organizerId !== undefined
        ? prisma.leagueTeamMember
            .findMany({
              where: {
                userId: { in: userIds },
                status: "ACTIVE",
                role: "PLAYER",
                leagueTeam: {
                  status: "ACTIVE",
                  leagueEdition: { organizerId: params.scope.organizerId },
                  ...(params.scope.teamId !== undefined
                    ? { teamId: params.scope.teamId }
                    : {}),
                  ...(params.scope.organizationId !== undefined
                    ? { team: { organizationId: params.scope.organizationId } }
                    : {}),
                },
              },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: {
                userId: true,
                leagueTeam: {
                  select: {
                    team: {
                      select: {
                        id: true,
                        name: true,
                        logoUrl: true,
                        organization: { select: { id: true, name: true } },
                        ageCategory: { select: { id: true, name: true } },
                      },
                    },
                  },
                },
              },
            })
            .then((ltms) =>
              ltms.map((m) => ({
                userId: m.userId,
                team: m.leagueTeam.team,
              })),
            )
        : prisma.teamMember.findMany({
            where: {
              userId: { in: userIds },
              status: "ACTIVE",
              role: "PLAYER",
              ...(params.scope.teamId !== undefined
                ? { teamId: params.scope.teamId }
                : {}),
              ...(params.scope.organizationId !== undefined
                ? { organizationId: params.scope.organizationId }
                : {}),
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
                  ageCategory: { select: { id: true, name: true } },
                },
              },
            },
          }),
      prisma.player.findMany({
        where: { userId: { in: userIds } },
        select: {
          userId: true,
          positions: { select: { position: true } },
        },
      }),
    ]);

    for (const m of memberships) {
      if (!contextByUserId.has(m.userId)) {
        contextByUserId.set(m.userId, {
          team: {
            id: m.team.id,
            name: m.team.name,
            logoUrl: getPublicFileUrl(m.team.logoUrl, baseUrl),
          },
          organization: m.team.organization,
          ageCategory: m.team.ageCategory,
        });
      }
    }

    for (const p of playerRows) {
      positionsByUserId.set(p.userId, mapPlayerPositionEntries(p.positions));
    }
  }

  const items: AdminPlayerReportRow[] = rows.map((r) => {
    const uid = Number(r.userId);
    const summary = buildPlayerStatsSummary(
      rowToCounters(r),
      Number(r.gamesPlayed),
      Number(r.gamesStarted ?? 0),
    );
    const ctx = contextByUserId.get(uid);
    return {
      userId: uid,
      fullName: r.fullName,
      photoUrl: getPublicFileUrl(r.rawPhoto, baseUrl),
      positions: positionsByUserId.get(uid) ?? [],
      team: ctx?.team ?? null,
      organization: ctx?.organization ?? null,
      ageCategory: ctx?.ageCategory ?? null,
      ...summary,
    };
  });

  return {
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: params.page,
    pageSize: params.pageSize,
  };
}

function getTeamOrderExpr(
  sortBy: AdminTeamSortField,
  mode: ReportDisplayMode,
): Prisma.Sql {
  const isPerGame = mode === "perGame";
  switch (sortBy) {
    case "winPct":
      return Prisma.sql`(tout.wins / NULLIF(tout.gamesPlayed, 0))`;
    case "wins":
      return Prisma.sql`tout.wins`;
    case "losses":
      return Prisma.sql`tout.losses`;
    case "forfeitLosses":
      return Prisma.sql`tout.forfeitLosses`;
    case "gp":
      return Prisma.sql`tout.gamesPlayed`;
    case "ppgFor":
      return Prisma.sql`(tout.pointsFor / NULLIF(tout.gamesPlayed, 0))`;
    case "ppgAgainst":
      return Prisma.sql`(tout.pointsAgainst / NULLIF(tout.gamesPlayed, 0))`;
    case "pointDiff":
      return Prisma.sql`((tout.pointsFor - tout.pointsAgainst) / NULLIF(tout.gamesPlayed, 0))`;
    case "pointsFor":
      return Prisma.sql`tout.pointsFor`;
    case "pointsAgainst":
      return Prisma.sql`tout.pointsAgainst`;
    case "trb":
      return isPerGame
        ? Prisma.sql`((COALESCE(tb.orb, 0) + COALESCE(tb.drb, 0)) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`(COALESCE(tb.orb, 0) + COALESCE(tb.drb, 0))`;
    case "ast":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.ast, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.ast, 0)`;
    case "stl":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.stl, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.stl, 0)`;
    case "blk":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.blk, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.blk, 0)`;
    case "tov":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.tov, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.tov, 0)`;
    case "pf":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.pf, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.pf, 0)`;
    case "fgPct":
      return Prisma.sql`((COALESCE(tb.fg2m, 0) + COALESCE(tb.fg3m, 0)) / NULLIF(COALESCE(tb.fg2a, 0) + COALESCE(tb.fg3a, 0), 0))`;
    case "fg3Pct":
      return Prisma.sql`(COALESCE(tb.fg3m, 0) / NULLIF(COALESCE(tb.fg3a, 0), 0))`;
    case "ftPct":
      return Prisma.sql`(COALESCE(tb.ftm, 0) / NULLIF(COALESCE(tb.fta, 0), 0))`;
    case "eff":
      return isPerGame
        ? Prisma.sql`(COALESCE(tb.eff, 0) / NULLIF(tb.boxScoreGames, 0))`
        : Prisma.sql`COALESCE(tb.eff, 0)`;
    case "name":
      return Prisma.sql`t.name`;
  }
}

interface RawAdminTeamRow extends RawStatTotalsRow {
  teamId: number;
  teamName: string;
  teamLogoUrl: string | null;
  teamStatus: string;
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

export async function queryAdminTeamsReport(params: {
  scope: ReportScopeFilter;
  minGames: number;
  search?: string;
  mode: ReportDisplayMode;
  sortBy: AdminTeamSortField;
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
}): Promise<{
  items: AdminTeamReportRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(params.scope);
  const offset = (params.page - 1) * params.pageSize;

  const orgSql =
    params.scope.organizationId !== undefined
      ? Prisma.sql`AND t.organization_id = ${params.scope.organizationId}`
      : Prisma.empty;
  const teamSql =
    params.scope.teamId !== undefined
      ? Prisma.sql`AND t.id = ${params.scope.teamId}`
      : Prisma.empty;
  const searchSql = params.search
    ? Prisma.sql`AND (t.name LIKE ${escapeLike(params.search)} ESCAPE '|' OR o.name LIKE ${escapeLike(params.search)} ESCAPE '|')`
    : Prisma.empty;

  const sortExpr = getTeamOrderExpr(params.sortBy, params.mode);
  const dirSql = params.sortDir === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawAdminTeamRow[]>`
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
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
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
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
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
          COALESCE(SUM(pgs.pf), 0) AS pf,
          COALESCE(SUM(${EFF_ROW_EXPR}), 0) AS eff
        FROM league_teams lt
        INNER JOIN player_game_stats pgs ON pgs.league_team_id = lt.id
        INNER JOIN games g ON g.id = pgs.game_id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.status = 'ACTIVE'
          AND g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          ${scopeSql}
        GROUP BY lt.team_id
      )
      SELECT
        t.id AS teamId,
        t.name AS teamName,
        t.logo_url AS teamLogoUrl,
        t.status AS teamStatus,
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
      WHERE t.status <> 'DELETED'
        AND o.status <> 'DELETED'
        AND tout.gamesPlayed >= ${params.minGames}
        ${orgSql}
        ${teamSql}
        ${searchSql}
      ORDER BY (${sortExpr} IS NULL) ASC, ${sortExpr} ${dirSql}, tout.wins DESC, t.id ASC
      LIMIT ${params.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      WITH team_outcomes AS (
        SELECT teamId, COUNT(*) AS gamesPlayed
        FROM (
          SELECT lt.team_id AS teamId
          FROM league_teams lt
          INNER JOIN games g ON g.home_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            ${scopeSql}
          UNION ALL
          SELECT lt.team_id AS teamId
          FROM league_teams lt
          INNER JOIN games g ON g.away_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND g.status = 'FINISHED'
            ${scopeSql}
        ) raw_team_games
        GROUP BY teamId
      )
      SELECT COUNT(*) AS total
      FROM team_outcomes tout
      INNER JOIN teams t ON t.id = tout.teamId
      INNER JOIN organizations o ON o.id = t.organization_id
      WHERE t.status <> 'DELETED'
        AND o.status <> 'DELETED'
        AND tout.gamesPlayed >= ${params.minGames}
        ${orgSql}
        ${teamSql}
        ${searchSql}
    `,
  ]);

  const items: AdminTeamReportRow[] = rows.map((r) => ({
    teamId: Number(r.teamId),
    name: r.teamName,
    logoUrl: getPublicFileUrl(r.teamLogoUrl, baseUrl),
    status: r.teamStatus,
    organization: { id: Number(r.orgId), name: r.orgName },
    ageCategory:
      r.ageCategoryId !== null
        ? { id: Number(r.ageCategoryId), name: r.ageCategoryName ?? "" }
        : null,
    summary: buildTeamStatsSummary(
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
    ),
  }));

  return {
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: params.page,
    pageSize: params.pageSize,
  };
}

export async function queryAdminTeamDetailReport(
  teamId: number,
  scope: ReportScopeFilter,
): Promise<AdminTeamDetailReport> {
  const baseUrl = process.env.BASE_URL;
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      status: true,
      organization: { select: { id: true, name: true, logoUrl: true } },
      ageCategory: { select: { id: true, name: true } },
    },
  });
  if (!team || team.status === "DELETED") {
    throw new AppError(404, messages.error.team.notFound);
  }
  if (
    scope.organizationId !== undefined &&
    team.organization.id !== scope.organizationId
  ) {
    throw new AppError(404, messages.error.team.notFound);
  }

  if (scope.organizerId !== undefined) {
    const participates = await prisma.leagueTeam.findFirst({
      where: {
        teamId,
        status: "ACTIVE",
        leagueEdition: { organizerId: scope.organizerId },
      },
      select: { id: true },
    });
    if (!participates) {
      throw new AppError(404, messages.error.team.notFound);
    }
  }

  const gameWhereFilters: Prisma.GameWhereInput[] = [
    {
      OR: [
        {
          homeTeam: {
            teamId,
            status: "ACTIVE",
            ...(scope.organizationId !== undefined
              ? { team: { organizationId: scope.organizationId } }
              : {}),
          },
        },
        {
          awayTeam: {
            teamId,
            status: "ACTIVE",
            ...(scope.organizationId !== undefined
              ? { team: { organizationId: scope.organizationId } }
              : {}),
          },
        },
      ],
    },
  ];
  if (scope.organizerId !== undefined) {
    gameWhereFilters.push({ leagueEdition: { organizerId: scope.organizerId } });
  }
  if (scope.editionId !== undefined) {
    gameWhereFilters.push({ leagueEditionId: scope.editionId });
  }
  if (
    scope.seriesId !== undefined ||
    scope.ageCategoryId !== undefined ||
    scope.seasonId !== undefined
  ) {
    gameWhereFilters.push({
      leagueEdition: {
        ...(scope.seriesId !== undefined ? { seriesId: scope.seriesId } : {}),
        ...(scope.ageCategoryId !== undefined
          ? { series: { ageCategoryId: scope.ageCategoryId } }
          : {}),
        ...(scope.seasonId !== undefined
          ? { ageCategoryCutoff: { seasonId: scope.seasonId } }
          : {}),
      },
    });
  }
  if (scope.dateFrom !== undefined || scope.dateTo !== undefined) {
    gameWhereFilters.push({
      scheduledDate: {
        ...(scope.dateFrom !== undefined ? { gte: scope.dateFrom } : {}),
        ...(scope.dateTo !== undefined ? { lte: scope.dateTo } : {}),
      },
    });
  }

  const [teamReport, playersReport, gameRows] = await Promise.all([
    queryAdminTeamsReport({
      scope: { ...scope, teamId },
      minGames: 0,
      mode: "perGame",
      sortBy: "wins",
      sortDir: "desc",
      page: 1,
      pageSize: 1,
    }),
    queryAdminPlayersReport({
      scope: { ...scope, teamId },
      minGames: 1,
      mode: "perGame",
      sortBy: "eff",
      sortDir: "desc",
      page: 1,
      pageSize: 100,
    }),
    prisma.game.findMany({
      where: { AND: gameWhereFilters },
      orderBy: [{ scheduledDate: "desc" }, { scheduledTime: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        leagueEditionId: true,
        status: true,
        resultType: true,
        scheduledDate: true,
        scheduledTime: true,
        homeScore: true,
        awayScore: true,
        homeTeam: {
          select: {
            teamId: true,
            team: { select: { id: true, name: true, logoUrl: true } },
          },
        },
        awayTeam: {
          select: {
            teamId: true,
            team: { select: { id: true, name: true, logoUrl: true } },
          },
        },
        leagueEdition: {
          select: {
            series: {
              select: {
                id: true,
                name: true,
                ageCategory: { select: { id: true, name: true } },
              },
            },
            ageCategoryCutoff: {
              select: { season: { select: { id: true, name: true } } },
            },
          },
        },
      },
    }),
  ]);

  const summary =
    teamReport.items[0]?.summary ??
    buildTeamStatsSummary({
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      forfeitLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    });

  return {
    team: {
      id: team.id,
      name: team.name,
      logoUrl: getPublicFileUrl(team.logoUrl, baseUrl),
      status: team.status,
      organization: {
        id: team.organization.id,
        name: team.organization.name,
        logoUrl: getPublicFileUrl(team.organization.logoUrl, baseUrl),
      },
      ageCategory: team.ageCategory,
    },
    summary,
    players: playersReport.items,
    games: gameRows.map((g) => {
      const isHome = g.homeTeam.teamId === teamId;
      const teamScore = isHome ? g.homeScore : g.awayScore;
      const opponentScore = isHome ? g.awayScore : g.homeScore;
      const opp = isHome ? g.awayTeam.team : g.homeTeam.team;
      let result: "W" | "L" | null = null;
      if (
        g.status === "FINISHED" &&
        teamScore !== null &&
        opponentScore !== null &&
        teamScore !== opponentScore
      ) {
        result = teamScore > opponentScore ? "W" : "L";
      }
      return {
        gameId: g.id,
        leagueEditionId: g.leagueEditionId,
        status: g.status,
        resultType: g.resultType,
        scheduledDate: gregorianToJalali(g.scheduledDate),
        scheduledTime: g.scheduledTime,
        isHome,
        teamScore,
        opponentScore,
        result,
        opponent: {
          id: opp.id,
          name: opp.name,
          logoUrl: getPublicFileUrl(opp.logoUrl, baseUrl),
        },
        league: {
          seriesId: g.leagueEdition.series.id,
          seriesName: g.leagueEdition.series.name,
          ageCategory: g.leagueEdition.series.ageCategory,
          season: g.leagueEdition.ageCategoryCutoff.season,
        },
      };
    }),
  };
}

interface RawCompetitionGamesSummaryRow {
  total: bigint | number;
  scheduled: bigint | number | null;
  live: bigint | number | null;
  finished: bigint | number | null;
  finishedNormal: bigint | number | null;
  finishedForfeit: bigint | number | null;
  canceled: bigint | number | null;
  totalPointsScored: bigint | number | null;
  avgTotalPointsPerGame: number | string | null;
  avgWinningMargin: number | string | null;
}

interface RawCompetitionShootingRow {
  fgm: bigint | number | null;
  fga: bigint | number | null;
  fg3m: bigint | number | null;
  fg3a: bigint | number | null;
  ftm: bigint | number | null;
  fta: bigint | number | null;
}

interface RawCompetitionEditionRow {
  editionId: number;
  status: string;
  seriesId: number;
  seriesName: string;
  seriesLogoUrl: string | null;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
  teamsCount: bigint | number;
  totalGames: bigint | number;
  scheduledGames: bigint | number | null;
  liveGames: bigint | number | null;
  finishedGames: bigint | number | null;
  forfeitGames: bigint | number | null;
  canceledGames: bigint | number | null;
}

export async function queryAdminCompetitionsReport(
  scope: ReportScopeFilter,
): Promise<AdminCompetitionsReport> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(scope);

  const editionScopeClauses: Prisma.Sql[] = [];
  if (scope.organizerId !== undefined) {
    editionScopeClauses.push(
      Prisma.sql`AND le.organizer_id = ${scope.organizerId}`,
    );
  }
  if (scope.seasonId !== undefined) {
    editionScopeClauses.push(Prisma.sql`AND acc.season_id = ${scope.seasonId}`);
  }
  if (scope.ageCategoryId !== undefined) {
    editionScopeClauses.push(
      Prisma.sql`AND ls.age_category_id = ${scope.ageCategoryId}`,
    );
  }
  if (scope.seriesId !== undefined) {
    editionScopeClauses.push(Prisma.sql`AND le.series_id = ${scope.seriesId}`);
  }
  if (scope.editionId !== undefined) {
    editionScopeClauses.push(Prisma.sql`AND le.id = ${scope.editionId}`);
  }
  const editionScopeSql =
    editionScopeClauses.length > 0
      ? Prisma.join(editionScopeClauses, " ")
      : Prisma.empty;

  const gameDateClauses: Prisma.Sql[] = [];
  if (scope.dateFrom !== undefined) {
    gameDateClauses.push(
      Prisma.sql`AND g.scheduled_date >= ${dateDayStart(scope.dateFrom)}`,
    );
  }
  if (scope.dateTo !== undefined) {
    gameDateClauses.push(
      Prisma.sql`AND g.scheduled_date <= ${dateDayEnd(scope.dateTo)}`,
    );
  }
  const gameDateSql =
    gameDateClauses.length > 0
      ? Prisma.join(gameDateClauses, " ")
      : Prisma.empty;

  const [summaryRows, shootingRows, editionRows, records] = await Promise.all([
    prisma.$queryRaw<RawCompetitionGamesSummaryRow[]>`
      SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN g.status = 'SCHEDULED' THEN 1 ELSE 0 END), 0) AS scheduled,
        COALESCE(SUM(CASE WHEN g.status = 'LIVE' THEN 1 ELSE 0 END), 0) AS live,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' THEN 1 ELSE 0 END), 0) AS finished,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'NORMAL' THEN 1 ELSE 0 END), 0) AS finishedNormal,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'FORFEIT' THEN 1 ELSE 0 END), 0) AS finishedForfeit,
        COALESCE(SUM(CASE WHEN g.status = 'CANCELED' THEN 1 ELSE 0 END), 0) AS canceled,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'NORMAL' AND g.home_score IS NOT NULL AND g.away_score IS NOT NULL THEN (g.home_score + g.away_score) ELSE 0 END), 0) AS totalPointsScored,
        AVG(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'NORMAL' AND g.home_score IS NOT NULL AND g.away_score IS NOT NULL THEN (g.home_score + g.away_score) END) AS avgTotalPointsPerGame,
        AVG(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'NORMAL' AND g.home_score IS NOT NULL AND g.away_score IS NOT NULL THEN ABS(g.home_score - g.away_score) END) AS avgWinningMargin
      FROM games g
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE 1 = 1
        ${scopeSql}
    `,
    prisma.$queryRaw<RawCompetitionShootingRow[]>`
      SELECT
        COALESCE(SUM(pgs.fg2m + pgs.fg3m), 0) AS fgm,
        COALESCE(SUM(pgs.fg2a + pgs.fg3a), 0) AS fga,
        COALESCE(SUM(pgs.fg3m), 0) AS fg3m,
        COALESCE(SUM(pgs.fg3a), 0) AS fg3a,
        COALESCE(SUM(pgs.ftm), 0) AS ftm,
        COALESCE(SUM(pgs.fta), 0) AS fta
      FROM player_game_stats pgs
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        ${scopeSql}
    `,
    prisma.$queryRaw<RawCompetitionEditionRow[]>`
      SELECT
        le.id AS editionId,
        le.status AS status,
        ls.id AS seriesId,
        ls.name AS seriesName,
        ls.logo_url AS seriesLogoUrl,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        s.id AS seasonId,
        s.name AS seasonName,
        (
          SELECT COUNT(*)
          FROM league_teams lt
          WHERE lt.league_edition_id = le.id AND lt.status = 'ACTIVE'
        ) AS teamsCount,
        COUNT(g.id) AS totalGames,
        COALESCE(SUM(CASE WHEN g.status = 'SCHEDULED' THEN 1 ELSE 0 END), 0) AS scheduledGames,
        COALESCE(SUM(CASE WHEN g.status = 'LIVE' THEN 1 ELSE 0 END), 0) AS liveGames,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' THEN 1 ELSE 0 END), 0) AS finishedGames,
        COALESCE(SUM(CASE WHEN g.status = 'FINISHED' AND g.result_type = 'FORFEIT' THEN 1 ELSE 0 END), 0) AS forfeitGames,
        COALESCE(SUM(CASE WHEN g.status = 'CANCELED' THEN 1 ELSE 0 END), 0) AS canceledGames
      FROM league_editions le
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      LEFT JOIN games g ON g.league_edition_id = le.id ${gameDateSql}
      WHERE 1 = 1
        ${editionScopeSql}
      GROUP BY le.id, le.status, ls.id, ls.name, ls.logo_url, ac.id, ac.name, s.id, s.name, s.start_date
      ORDER BY s.start_date DESC, le.id DESC
    `,
    querySingleGameRecords(scope, { includeDraftAndInactive: true }),
  ]);

  const sum = summaryRows[0];
  const shoot = shootingRows[0];
  const total = Number(sum?.total ?? 0);
  const canceled = Number(sum?.canceled ?? 0);
  const finished = Number(sum?.finished ?? 0);
  const activePool = total - canceled;

  return {
    gamesSummary: {
      total,
      scheduled: Number(sum?.scheduled ?? 0),
      live: Number(sum?.live ?? 0),
      finished,
      finishedNormal: Number(sum?.finishedNormal ?? 0),
      finishedForfeit: Number(sum?.finishedForfeit ?? 0),
      canceled,
      completionPct: computePct(finished, activePool),
    },
    scoringSummary: {
      totalPointsScored: Number(sum?.totalPointsScored ?? 0),
      avgTotalPointsPerGame:
        sum?.avgTotalPointsPerGame !== null &&
        sum?.avgTotalPointsPerGame !== undefined
          ? round1(Number(sum.avgTotalPointsPerGame))
          : 0,
      avgWinningMargin:
        sum?.avgWinningMargin !== null && sum?.avgWinningMargin !== undefined
          ? round1(Number(sum.avgWinningMargin))
          : 0,
      avgFgPct: computePct(Number(shoot?.fgm ?? 0), Number(shoot?.fga ?? 0)),
      avgFg3Pct: computePct(Number(shoot?.fg3m ?? 0), Number(shoot?.fg3a ?? 0)),
      avgFtPct: computePct(Number(shoot?.ftm ?? 0), Number(shoot?.fta ?? 0)),
    },
    editions: editionRows.map((e) => ({
      editionId: Number(e.editionId),
      status: e.status,
      series: {
        id: Number(e.seriesId),
        name: e.seriesName,
        logoUrl: getPublicFileUrl(e.seriesLogoUrl, baseUrl),
      },
      ageCategory: {
        id: Number(e.ageCategoryId),
        name: e.ageCategoryName,
      },
      season: {
        id: Number(e.seasonId),
        name: e.seasonName,
      },
      teamsCount: Number(e.teamsCount),
      totalGames: Number(e.totalGames),
      scheduledGames: Number(e.scheduledGames ?? 0),
      liveGames: Number(e.liveGames ?? 0),
      finishedGames: Number(e.finishedGames ?? 0),
      forfeitGames: Number(e.forfeitGames ?? 0),
      canceledGames: Number(e.canceledGames ?? 0),
    })),
    records,
  };
}

function getOrgOrderExpr(sortBy: AdminOrgSortField): Prisma.Sql {
  switch (sortBy) {
    case "winPct":
      return Prisma.sql`(COALESCE(oo.wins, 0) / NULLIF(COALESCE(oo.gamesPlayed, 0), 0))`;
    case "wins":
      return Prisma.sql`COALESCE(oo.wins, 0)`;
    case "losses":
      return Prisma.sql`COALESCE(oo.losses, 0)`;
    case "gamesPlayed":
      return Prisma.sql`COALESCE(oo.gamesPlayed, 0)`;
    case "activeTeamsCount":
      return Prisma.sql`COALESCE(ot.activeTeamsCount, 0)`;
    case "editionsCount":
      return Prisma.sql`COALESCE(oe.editionsCount, 0)`;
    case "playersCount":
      return Prisma.sql`COALESCE(om.playersCount, 0)`;
    case "coachesCount":
      return Prisma.sql`COALESCE(om.coachesCount, 0)`;
    case "name":
      return Prisma.sql`o.name`;
  }
}

interface RawAdminOrgRow {
  organizationId: number;
  name: string;
  logoUrl: string | null;
  city: string | null;
  status: string;
  activeTeamsCount: bigint | number;
  editionsCount: bigint | number;
  playersCount: bigint | number;
  coachesCount: bigint | number;
  gamesPlayed: bigint | number;
  wins: bigint | number;
  losses: bigint | number;
  forfeitLosses: bigint | number;
}

export async function queryAdminOrganizationsReport(params: {
  scope: ReportScopeFilter;
  search?: string;
  sortBy: AdminOrgSortField;
  sortDir: "asc" | "desc";
  page: number;
  pageSize: number;
}): Promise<{
  items: AdminOrganizationReportRow[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(params.scope);
  const offset = (params.page - 1) * params.pageSize;

  const teamAgeSql =
    params.scope.ageCategoryId !== undefined
      ? Prisma.sql`AND t.age_category_id = ${params.scope.ageCategoryId}`
      : Prisma.empty;
  const memberSeasonSql =
    params.scope.seasonId !== undefined
      ? Prisma.sql`AND EXISTS (
          SELECT 1
          FROM league_team_members ltm_s
          INNER JOIN league_teams lt_s ON lt_s.id = ltm_s.league_team_id
          INNER JOIN league_editions le_s ON le_s.id = lt_s.league_edition_id
          INNER JOIN age_category_cutoffs acc_s ON acc_s.id = le_s.age_category_cutoff_id
          WHERE ltm_s.user_id = tm.user_id
            AND lt_s.team_id = tm.team_id
            AND ltm_s.status = 'ACTIVE'
            AND lt_s.status = 'ACTIVE'
            AND acc_s.season_id = ${params.scope.seasonId}
        )`
      : Prisma.empty;
  const editionClauses: Prisma.Sql[] = [];
  if (params.scope.organizerId !== undefined) {
    editionClauses.push(
      Prisma.sql`AND le.organizer_id = ${params.scope.organizerId}`,
    );
  }
  if (params.scope.seasonId !== undefined) {
    editionClauses.push(Prisma.sql`AND acc.season_id = ${params.scope.seasonId}`);
  }
  if (params.scope.ageCategoryId !== undefined) {
    editionClauses.push(
      Prisma.sql`AND ls.age_category_id = ${params.scope.ageCategoryId}`,
    );
  }
  if (params.scope.seriesId !== undefined) {
    editionClauses.push(Prisma.sql`AND le.series_id = ${params.scope.seriesId}`);
  }
  if (params.scope.editionId !== undefined) {
    editionClauses.push(Prisma.sql`AND le.id = ${params.scope.editionId}`);
  }
  const editionScopeSql =
    editionClauses.length > 0 ? Prisma.join(editionClauses, " ") : Prisma.empty;

  const orgFilterSql =
    params.scope.organizationId !== undefined
      ? Prisma.sql`AND o.id = ${params.scope.organizationId}`
      : Prisma.empty;
  const searchSql = params.search
    ? Prisma.sql`AND (o.name LIKE ${escapeLike(params.search)} ESCAPE '|' OR o.city LIKE ${escapeLike(params.search)} ESCAPE '|')`
    : Prisma.empty;

  const sortExpr = getOrgOrderExpr(params.sortBy);
  const dirSql = params.sortDir === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;

  const isOrganizerScoped = params.scope.organizerId !== undefined;
  const orgTeamsCteSql = isOrganizerScoped
    ? Prisma.sql`
        SELECT
          t.organization_id AS orgId,
          COUNT(DISTINCT t.id) AS activeTeamsCount
        FROM league_teams lt
        INNER JOIN teams t ON t.id = lt.team_id
        INNER JOIN league_editions le ON le.id = lt.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.status = 'ACTIVE'
          AND t.status = 'ACTIVE'
          ${teamAgeSql}
          ${editionScopeSql}
        GROUP BY t.organization_id
      `
    : Prisma.sql`
        SELECT
          t.organization_id AS orgId,
          COUNT(*) AS activeTeamsCount
        FROM teams t
        WHERE t.status = 'ACTIVE'
          ${teamAgeSql}
        GROUP BY t.organization_id
      `;
  const orgMembersCteSql = isOrganizerScoped
    ? Prisma.sql`
        SELECT
          t.organization_id AS orgId,
          COUNT(DISTINCT CASE WHEN ltm.role = 'PLAYER' THEN ltm.user_id END) AS playersCount,
          COUNT(DISTINCT CASE WHEN ltm.role = 'COACH' THEN ltm.user_id END) AS coachesCount
        FROM league_team_members ltm
        INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
        INNER JOIN teams t ON t.id = lt.team_id
        INNER JOIN league_editions le ON le.id = lt.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        INNER JOIN users u ON u.id = ltm.user_id
        WHERE ltm.status = 'ACTIVE'
          AND lt.status = 'ACTIVE'
          AND t.status <> 'DELETED'
          AND u.status <> 'DELETED'
          ${teamAgeSql}
          ${editionScopeSql}
        GROUP BY t.organization_id
      `
    : Prisma.sql`
        SELECT
          tm.organization_id AS orgId,
          COUNT(DISTINCT CASE WHEN tm.role = 'PLAYER' THEN tm.user_id END) AS playersCount,
          COUNT(DISTINCT CASE WHEN tm.role = 'COACH' THEN tm.user_id END) AS coachesCount
        FROM team_members tm
        INNER JOIN teams t ON t.id = tm.team_id
        INNER JOIN users u ON u.id = tm.user_id
        WHERE tm.status = 'ACTIVE'
          AND t.status <> 'DELETED'
          AND u.status <> 'DELETED'
          ${memberSeasonSql}
          ${teamAgeSql}
        GROUP BY tm.organization_id
      `;
  const orgParticipationSql = isOrganizerScoped
    ? Prisma.sql`AND EXISTS (
        SELECT 1
        FROM league_teams lt_p
        INNER JOIN teams t_p ON t_p.id = lt_p.team_id
        INNER JOIN league_editions le_p ON le_p.id = lt_p.league_edition_id
        WHERE t_p.organization_id = o.id
          AND lt_p.status = 'ACTIVE'
          AND t_p.status <> 'DELETED'
          AND le_p.organizer_id = ${params.scope.organizerId}
      )`
    : Prisma.empty;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawAdminOrgRow[]>`
      WITH org_teams AS (
        ${orgTeamsCteSql}
      ),
      org_editions AS (
        SELECT
          t.organization_id AS orgId,
          COUNT(DISTINCT le.id) AS editionsCount
        FROM league_teams lt
        INNER JOIN teams t ON t.id = lt.team_id
        INNER JOIN league_editions le ON le.id = lt.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE lt.status = 'ACTIVE'
          AND t.status <> 'DELETED'
          ${editionScopeSql}
        GROUP BY t.organization_id
      ),
      org_members AS (
        ${orgMembersCteSql}
      ),
      org_outcomes AS (
        SELECT
          orgId,
          COUNT(*) AS gamesPlayed,
          COALESCE(SUM(isWin), 0) AS wins,
          COALESCE(SUM(isLoss), 0) AS losses,
          COALESCE(SUM(isForfeitLoss), 0) AS forfeitLosses
        FROM (
          SELECT
            t.organization_id AS orgId,
            CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS isWin,
            CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS isLoss,
            CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS isForfeitLoss
          FROM league_teams lt
          INNER JOIN teams t ON t.id = lt.team_id
          INNER JOIN games g ON g.home_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND t.status <> 'DELETED'
            AND g.status = 'FINISHED'
            ${scopeSql}
          UNION ALL
          SELECT
            t.organization_id AS orgId,
            CASE WHEN g.away_score > g.home_score THEN 1 ELSE 0 END AS isWin,
            CASE WHEN g.home_score > g.away_score THEN 1 ELSE 0 END AS isLoss,
            CASE WHEN g.result_type = 'FORFEIT' AND g.forfeit_league_team_id = lt.id THEN 1 ELSE 0 END AS isForfeitLoss
          FROM league_teams lt
          INNER JOIN teams t ON t.id = lt.team_id
          INNER JOIN games g ON g.away_league_team_id = lt.id
          INNER JOIN league_editions le ON le.id = g.league_edition_id
          INNER JOIN league_series ls ON ls.id = le.series_id
          INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
          WHERE lt.status = 'ACTIVE'
            AND t.status <> 'DELETED'
            AND g.status = 'FINISHED'
            ${scopeSql}
        ) raw_org_games
        GROUP BY orgId
      )
      SELECT
        o.id AS organizationId,
        o.name AS name,
        o.logo_url AS logoUrl,
        o.city AS city,
        o.status AS status,
        COALESCE(ot.activeTeamsCount, 0) AS activeTeamsCount,
        COALESCE(oe.editionsCount, 0) AS editionsCount,
        COALESCE(om.playersCount, 0) AS playersCount,
        COALESCE(om.coachesCount, 0) AS coachesCount,
        COALESCE(oo.gamesPlayed, 0) AS gamesPlayed,
        COALESCE(oo.wins, 0) AS wins,
        COALESCE(oo.losses, 0) AS losses,
        COALESCE(oo.forfeitLosses, 0) AS forfeitLosses
      FROM organizations o
      LEFT JOIN org_teams ot ON ot.orgId = o.id
      LEFT JOIN org_editions oe ON oe.orgId = o.id
      LEFT JOIN org_members om ON om.orgId = o.id
      LEFT JOIN org_outcomes oo ON oo.orgId = o.id
      WHERE o.status <> 'DELETED'
        ${orgParticipationSql}
        ${orgFilterSql}
        ${searchSql}
      ORDER BY (${sortExpr} IS NULL) ASC, ${sortExpr} ${dirSql}, o.id ASC
      LIMIT ${params.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM organizations o
      WHERE o.status <> 'DELETED'
        ${orgParticipationSql}
        ${orgFilterSql}
        ${searchSql}
    `,
  ]);

  return {
    items: rows.map((r) => {
      const gamesPlayed = Number(r.gamesPlayed);
      const wins = Number(r.wins);
      return {
        organizationId: Number(r.organizationId),
        name: r.name,
        logoUrl: getPublicFileUrl(r.logoUrl, baseUrl),
        city: r.city,
        status: r.status,
        activeTeamsCount: Number(r.activeTeamsCount),
        editionsCount: Number(r.editionsCount),
        playersCount: Number(r.playersCount),
        coachesCount: Number(r.coachesCount),
        gamesPlayed,
        wins,
        losses: Number(r.losses),
        forfeitLosses: Number(r.forfeitLosses),
        winPct: computePct(wins, gamesPlayed),
      };
    }),
    total: Number(countRows[0]?.total ?? 0),
    page: params.page,
    pageSize: params.pageSize,
  };
}

interface RawAuditGameRow {
  gameId: number;
  leagueEditionId: number;
  status: string;
  resultType: string | null;
  scheduledDate: Date | null;
  scheduledTime: string | null;
  homeScore: number | null;
  awayScore: number | null;
  homeTeamId: number;
  homeTeamName: string;
  homeTeamLogoUrl: string | null;
  awayTeamId: number;
  awayTeamName: string;
  awayTeamLogoUrl: string | null;
  seriesId: number;
  seriesName: string;
  ageCategoryId: number;
  ageCategoryName: string;
  seasonId: number;
  seasonName: string;
  homeStatsPoints?: bigint | number | null;
  awayStatsPoints?: bigint | number | null;
  forfeitTeamId?: number | null;
  forfeitTeamName?: string | null;
}

function mapAuditGameRow(
  r: RawAuditGameRow,
  baseUrl: string | undefined,
): AuditGameItem {
  return {
    gameId: Number(r.gameId),
    leagueEditionId: Number(r.leagueEditionId),
    status: r.status,
    resultType: r.resultType,
    scheduledDate: gregorianToJalali(r.scheduledDate),
    scheduledTime: r.scheduledTime,
    homeScore: r.homeScore !== null ? Number(r.homeScore) : null,
    awayScore: r.awayScore !== null ? Number(r.awayScore) : null,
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
  };
}

interface RawHighFoulRow {
  userId: number;
  fullName: string;
  rawPhoto: string | null;
  gamesPlayed: bigint | number;
  totalFouls: bigint | number;
}

export async function queryAdminAuditReport(
  scope: ReportScopeFilter = {},
  limit = 25,
): Promise<AdminAuditReport> {
  const baseUrl = process.env.BASE_URL;
  const scopeSql = buildScopeSql(scope);
  const todayStart = tehranDayStart();

  const [
    withoutStatsRows,
    withoutStatsCountRows,
    mismatchRows,
    mismatchCountRows,
    overdueRows,
    overdueCountRows,
    forfeitRows,
    forfeitCountRows,
    foulRows,
  ] = await Promise.all([
    prisma.$queryRaw<RawAuditGameRow[]>`
      SELECT
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.status AS status,
        g.result_type AS resultType,
        g.scheduled_date AS scheduledDate,
        g.scheduled_time AS scheduledTime,
        g.home_score AS homeScore,
        g.away_score AS awayScore,
        ht.id AS homeTeamId,
        ht.name AS homeTeamName,
        ht.logo_url AS homeTeamLogoUrl,
        at.id AS awayTeamId,
        at.name AS awayTeamName,
        at.logo_url AS awayTeamLogoUrl,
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
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND NOT EXISTS (
          SELECT 1
          FROM player_game_stats pgs
          WHERE pgs.game_id = g.id
            AND ${PLAYER_APPEARED_SQL}
        )
        ${scopeSql}
      ORDER BY (g.scheduled_date IS NULL) ASC, g.scheduled_date DESC, g.id DESC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM games g
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND NOT EXISTS (
          SELECT 1
          FROM player_game_stats pgs
          WHERE pgs.game_id = g.id
            AND ${PLAYER_APPEARED_SQL}
        )
        ${scopeSql}
    `,
    prisma.$queryRaw<RawAuditGameRow[]>`
      SELECT
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.status AS status,
        g.result_type AS resultType,
        g.scheduled_date AS scheduledDate,
        g.scheduled_time AS scheduledTime,
        g.home_score AS homeScore,
        g.away_score AS awayScore,
        ht.id AS homeTeamId,
        ht.name AS homeTeamName,
        ht.logo_url AS homeTeamLogoUrl,
        at.id AS awayTeamId,
        at.name AS awayTeamName,
        at.logo_url AS awayTeamLogoUrl,
        ls.id AS seriesId,
        ls.name AS seriesName,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        s.id AS seasonId,
        s.name AS seasonName,
        COALESCE(SUM(CASE WHEN pgs.league_team_id = g.home_league_team_id THEN pgs.points ELSE 0 END), 0) AS homeStatsPoints,
        COALESCE(SUM(CASE WHEN pgs.league_team_id = g.away_league_team_id THEN pgs.points ELSE 0 END), 0) AS awayStatsPoints
      FROM games g
      INNER JOIN player_game_stats pgs ON pgs.game_id = g.id
      INNER JOIN league_teams hlt ON hlt.id = g.home_league_team_id
      INNER JOIN teams ht ON ht.id = hlt.team_id
      INNER JOIN league_teams alt ON alt.id = g.away_league_team_id
      INNER JOIN teams at ON at.id = alt.team_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND g.home_score IS NOT NULL
        AND g.away_score IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM player_game_stats pgs_chk
          WHERE pgs_chk.game_id = g.id
            AND (
              pgs_chk.is_starter = 1
              OR (
                pgs_chk.fg2m + pgs_chk.fg2a + pgs_chk.fg3m + pgs_chk.fg3a +
                pgs_chk.ftm + pgs_chk.fta + pgs_chk.orb + pgs_chk.drb +
                pgs_chk.ast + pgs_chk.stl + pgs_chk.blk + pgs_chk.tov + pgs_chk.pf
              ) > 0
              OR EXISTS (
                SELECT 1 FROM game_events ge
                WHERE ge.game_id = pgs_chk.game_id
                  AND ge.league_team_member_id = pgs_chk.league_team_member_id
                  AND ge.event_type = 'SUB_IN'
              )
            )
        )
        ${scopeSql}
      GROUP BY
        g.id, g.league_edition_id, g.status, g.result_type, g.scheduled_date, g.scheduled_time,
        g.home_score, g.away_score, ht.id, ht.name, ht.logo_url, at.id, at.name, at.logo_url,
        ls.id, ls.name, ac.id, ac.name, s.id, s.name
      HAVING homeStatsPoints <> g.home_score OR awayStatsPoints <> g.away_score
      ORDER BY (g.scheduled_date IS NULL) ASC, g.scheduled_date DESC, g.id DESC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM (
        SELECT
          g.id,
          g.home_score,
          g.away_score,
          COALESCE(SUM(CASE WHEN pgs.league_team_id = g.home_league_team_id THEN pgs.points ELSE 0 END), 0) AS homeStatsPoints,
          COALESCE(SUM(CASE WHEN pgs.league_team_id = g.away_league_team_id THEN pgs.points ELSE 0 END), 0) AS awayStatsPoints
        FROM games g
        INNER JOIN player_game_stats pgs ON pgs.game_id = g.id
        INNER JOIN league_editions le ON le.id = g.league_edition_id
        INNER JOIN league_series ls ON ls.id = le.series_id
        INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
        WHERE g.status = 'FINISHED'
          AND g.result_type = 'NORMAL'
          AND g.home_score IS NOT NULL
          AND g.away_score IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM player_game_stats pgs_chk
            WHERE pgs_chk.game_id = g.id
              AND (
                pgs_chk.is_starter = 1
                OR (
                  pgs_chk.fg2m + pgs_chk.fg2a + pgs_chk.fg3m + pgs_chk.fg3a +
                  pgs_chk.ftm + pgs_chk.fta + pgs_chk.orb + pgs_chk.drb +
                  pgs_chk.ast + pgs_chk.stl + pgs_chk.blk + pgs_chk.tov + pgs_chk.pf
                ) > 0
                OR EXISTS (
                  SELECT 1 FROM game_events ge
                  WHERE ge.game_id = pgs_chk.game_id
                    AND ge.league_team_member_id = pgs_chk.league_team_member_id
                    AND ge.event_type = 'SUB_IN'
                )
              )
          )
          ${scopeSql}
        GROUP BY g.id, g.home_score, g.away_score
        HAVING homeStatsPoints <> g.home_score OR awayStatsPoints <> g.away_score
      ) mismatch_tbl
    `,
    prisma.$queryRaw<RawAuditGameRow[]>`
      SELECT
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.status AS status,
        g.result_type AS resultType,
        g.scheduled_date AS scheduledDate,
        g.scheduled_time AS scheduledTime,
        g.home_score AS homeScore,
        g.away_score AS awayScore,
        ht.id AS homeTeamId,
        ht.name AS homeTeamName,
        ht.logo_url AS homeTeamLogoUrl,
        at.id AS awayTeamId,
        at.name AS awayTeamName,
        at.logo_url AS awayTeamLogoUrl,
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
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE g.status IN ('SCHEDULED', 'LIVE')
        AND g.scheduled_date IS NOT NULL
        AND g.scheduled_date < ${todayStart}
        ${scopeSql}
      ORDER BY g.scheduled_date ASC, g.id ASC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM games g
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE g.status IN ('SCHEDULED', 'LIVE')
        AND g.scheduled_date IS NOT NULL
        AND g.scheduled_date < ${todayStart}
        ${scopeSql}
    `,
    prisma.$queryRaw<RawAuditGameRow[]>`
      SELECT
        g.id AS gameId,
        g.league_edition_id AS leagueEditionId,
        g.status AS status,
        g.result_type AS resultType,
        g.scheduled_date AS scheduledDate,
        g.scheduled_time AS scheduledTime,
        g.home_score AS homeScore,
        g.away_score AS awayScore,
        ht.id AS homeTeamId,
        ht.name AS homeTeamName,
        ht.logo_url AS homeTeamLogoUrl,
        at.id AS awayTeamId,
        at.name AS awayTeamName,
        at.logo_url AS awayTeamLogoUrl,
        ls.id AS seriesId,
        ls.name AS seriesName,
        ac.id AS ageCategoryId,
        ac.name AS ageCategoryName,
        s.id AS seasonId,
        s.name AS seasonName,
        ft.id AS forfeitTeamId,
        ft.name AS forfeitTeamName
      FROM games g
      INNER JOIN league_teams hlt ON hlt.id = g.home_league_team_id
      INNER JOIN teams ht ON ht.id = hlt.team_id
      INNER JOIN league_teams alt ON alt.id = g.away_league_team_id
      INNER JOIN teams at ON at.id = alt.team_id
      LEFT JOIN league_teams flt ON flt.id = g.forfeit_league_team_id
      LEFT JOIN teams ft ON ft.id = flt.team_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      INNER JOIN age_categories ac ON ac.id = ls.age_category_id
      INNER JOIN seasons s ON s.id = acc.season_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'FORFEIT'
        ${scopeSql}
      ORDER BY (g.scheduled_date IS NULL) ASC, g.scheduled_date DESC, g.id DESC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT COUNT(*) AS total
      FROM games g
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE g.status = 'FINISHED'
        AND g.result_type = 'FORFEIT'
        ${scopeSql}
    `,
    prisma.$queryRaw<RawHighFoulRow[]>`
      SELECT
        u.id AS userId,
        MAX(u.full_name) AS fullName,
        MAX(COALESCE(p.photo_url, u.avatar_url)) AS rawPhoto,
        COUNT(DISTINCT pgs.game_id) AS gamesPlayed,
        SUM(pgs.pf) AS totalFouls
      FROM player_game_stats pgs
      INNER JOIN league_team_members ltm ON ltm.id = pgs.league_team_member_id
      INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
      INNER JOIN users u ON u.id = ltm.user_id
      LEFT JOIN players p ON p.user_id = u.id
      INNER JOIN games g ON g.id = pgs.game_id
      INNER JOIN league_editions le ON le.id = g.league_edition_id
      INNER JOIN league_series ls ON ls.id = le.series_id
      INNER JOIN age_category_cutoffs acc ON acc.id = le.age_category_cutoff_id
      WHERE u.status <> 'DELETED'
        AND ltm.status = 'ACTIVE'
        AND lt.status = 'ACTIVE'
        AND g.status = 'FINISHED'
        AND g.result_type = 'NORMAL'
        AND ${PLAYER_APPEARED_SQL}
        ${scopeSql}
      GROUP BY u.id
      HAVING SUM(pgs.pf) > 0
      ORDER BY SUM(pgs.pf) DESC, (SUM(pgs.pf) / COUNT(DISTINCT pgs.game_id)) DESC, u.id ASC
      LIMIT 20
    `,
  ]);

  const foulUserIds = foulRows.map((r) => Number(r.userId));
  const foulTeamByUserId = new Map<number, { id: number; name: string }>();
  if (foulUserIds.length > 0) {
    const memberships =
      scope.organizerId !== undefined
        ? await prisma.leagueTeamMember
            .findMany({
              where: {
                userId: { in: foulUserIds },
                status: "ACTIVE",
                role: "PLAYER",
                leagueTeam: {
                  status: "ACTIVE",
                  leagueEdition: { organizerId: scope.organizerId },
                },
              },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: {
                userId: true,
                leagueTeam: {
                  select: { team: { select: { id: true, name: true } } },
                },
              },
            })
            .then((ltms) =>
              ltms.map((m) => ({
                userId: m.userId,
                team: m.leagueTeam.team,
              })),
            )
        : await prisma.teamMember.findMany({
            where: {
              userId: { in: foulUserIds },
              status: "ACTIVE",
              role: "PLAYER",
            },
            orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
            select: {
              userId: true,
              team: { select: { id: true, name: true } },
            },
          });
    for (const m of memberships) {
      if (!foulTeamByUserId.has(m.userId)) {
        foulTeamByUserId.set(m.userId, m.team);
      }
    }
  }

  const highFoulPlayers: AuditHighFoulPlayerItem[] = foulRows.map((r) => {
    const uid = Number(r.userId);
    const gp = Number(r.gamesPlayed);
    const totalFouls = Number(r.totalFouls);
    return {
      userId: uid,
      fullName: r.fullName,
      photoUrl: getPublicFileUrl(r.rawPhoto, baseUrl),
      team: foulTeamByUserId.get(uid) ?? null,
      gamesPlayed: gp,
      totalFouls,
      foulsPerGame: gp > 0 ? round1(totalFouls / gp) : 0,
    };
  });

  const finishedWithoutStats = withoutStatsRows.map((r) =>
    mapAuditGameRow(r, baseUrl),
  );
  const scoreMismatches: AuditScoreMismatchItem[] = mismatchRows.map((r) => ({
    ...mapAuditGameRow(r, baseUrl),
    homeStatsPoints: Number(r.homeStatsPoints ?? 0),
    awayStatsPoints: Number(r.awayStatsPoints ?? 0),
  }));
  const overdueScheduled = overdueRows.map((r) => mapAuditGameRow(r, baseUrl));
  const forfeits: AuditForfeitItem[] = forfeitRows.map((r) => ({
    ...mapAuditGameRow(r, baseUrl),
    forfeitTeam:
      r.forfeitTeamId !== null && r.forfeitTeamId !== undefined
        ? { id: Number(r.forfeitTeamId), name: r.forfeitTeamName ?? "" }
        : null,
  }));

  return {
    summary: {
      finishedWithoutStatsCount: Number(withoutStatsCountRows[0]?.total ?? 0),
      scoreMismatchesCount: Number(mismatchCountRows[0]?.total ?? 0),
      overdueScheduledCount: Number(overdueCountRows[0]?.total ?? 0),
      forfeitsCount: Number(forfeitCountRows[0]?.total ?? 0),
    },
    finishedWithoutStats,
    scoreMismatches,
    overdueScheduled,
    forfeits,
    highFoulPlayers,
  };
}

const DASHBOARD_GAME_SELECT = {
  id: true,
  leagueEditionId: true,
  status: true,
  resultType: true,
  scheduledDate: true,
  scheduledTime: true,
  homeScore: true,
  awayScore: true,
  homeTeam: {
    select: { team: { select: { id: true, name: true, logoUrl: true } } },
  },
  awayTeam: {
    select: { team: { select: { id: true, name: true, logoUrl: true } } },
  },
  leagueEdition: {
    select: {
      series: {
        select: {
          id: true,
          name: true,
          ageCategory: { select: { id: true, name: true } },
        },
      },
      ageCategoryCutoff: {
        select: { season: { select: { id: true, name: true } } },
      },
    },
  },
} satisfies Prisma.GameSelect;

type DashboardGameRow = Prisma.GameGetPayload<{
  select: typeof DASHBOARD_GAME_SELECT;
}>;

function mapDashboardGame(
  g: DashboardGameRow,
  baseUrl: string | undefined,
): AuditGameItem {
  return {
    gameId: g.id,
    leagueEditionId: g.leagueEditionId,
    status: g.status,
    resultType: g.resultType,
    scheduledDate: gregorianToJalali(g.scheduledDate),
    scheduledTime: g.scheduledTime,
    homeScore: g.homeScore,
    awayScore: g.awayScore,
    homeTeam: {
      id: g.homeTeam.team.id,
      name: g.homeTeam.team.name,
      logoUrl: getPublicFileUrl(g.homeTeam.team.logoUrl, baseUrl),
    },
    awayTeam: {
      id: g.awayTeam.team.id,
      name: g.awayTeam.team.name,
      logoUrl: getPublicFileUrl(g.awayTeam.team.logoUrl, baseUrl),
    },
    league: {
      seriesId: g.leagueEdition.series.id,
      seriesName: g.leagueEdition.series.name,
      ageCategory: g.leagueEdition.series.ageCategory,
      season: g.leagueEdition.ageCategoryCutoff.season,
    },
  };
}

export async function queryAdminDashboard(): Promise<AdminDashboardReport> {
  const baseUrl = process.env.BASE_URL;
  const activeSeason =
    (await prisma.season.findFirst({
      where: { isActive: true },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: { id: true, name: true },
    })) ??
    (await prisma.season.findFirst({
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: { id: true, name: true },
    }));

  const todayDate = tehranDayStart();

  const [
    activeOrganizationsCount,
    activeTeamsCount,
    activePlayersCount,
    activeCoachesCount,
    openEditionsCount,
    registrationEditionsCount,
    liveGamesCount,
    finishedGamesInActiveSeason,
    auditReport,
    todayGameRows,
    liveGameRows,
    upcomingGameRows,
    finishedGameRows,
  ] = await Promise.all([
    prisma.organization.count({ where: { status: "ACTIVE" } }),
    prisma.team.count({
      where: { status: "ACTIVE", organization: { status: "ACTIVE" } },
    }),
    prisma.user.count({
      where: {
        status: "ACTIVE",
        roles: { some: { role: "PLAYER" } },
      },
    }),
    prisma.user.count({
      where: {
        status: "ACTIVE",
        roles: { some: { role: "COACH" } },
      },
    }),
    prisma.leagueEdition.count({ where: { status: "ACTIVE" } }),
    prisma.leagueEdition.count({ where: { status: "REGISTRATION" } }),
    prisma.game.count({ where: { status: "LIVE" } }),
    activeSeason
      ? prisma.game.count({
          where: {
            status: "FINISHED",
            leagueEdition: {
              ageCategoryCutoff: { seasonId: activeSeason.id },
            },
          },
        })
      : Promise.resolve(0),
    queryAdminAuditReport({}, 5),
    prisma.game.findMany({
      where: {
        OR: [
          { status: "LIVE" },
          {
            status: "SCHEDULED",
            scheduledDate: todayDate,
          },
        ],
      },
      orderBy: [{ scheduledTime: "asc" }, { id: "asc" }],
      take: 20,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: { status: "LIVE" },
      orderBy: [
        { scheduledDate: { sort: "asc", nulls: "last" } },
        { scheduledTime: { sort: "asc", nulls: "last" } },
        { id: "asc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: {
        status: "SCHEDULED",
        OR: [{ scheduledDate: { gte: todayDate } }, { scheduledDate: null }],
      },
      orderBy: [
        { scheduledDate: { sort: "asc", nulls: "last" } },
        { scheduledTime: { sort: "asc", nulls: "last" } },
        { id: "asc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: { status: "FINISHED" },
      orderBy: [
        { scheduledDate: { sort: "desc", nulls: "last" } },
        { scheduledTime: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
  ]);

  return {
    activeSeason,
    overview: {
      activeOrganizationsCount,
      activeTeamsCount,
      activePlayersCount,
      activeCoachesCount,
      openEditionsCount,
      registrationEditionsCount,
      liveGamesCount,
      finishedGamesInActiveSeason,
    },
    auditAlerts: auditReport.summary,
    todayGames: todayGameRows.map((g) => mapDashboardGame(g, baseUrl)),
    games: {
      live: liveGameRows.map((g) => mapDashboardGame(g, baseUrl)),
      upcoming: upcomingGameRows.map((g) => mapDashboardGame(g, baseUrl)),
      finished: finishedGameRows.map((g) => mapDashboardGame(g, baseUrl)),
    },
  };
}

/**
 * Fully tenant-scoped organizer dashboard (KPIs, audit alerts, and games).
 * Never leaks global clubs, teams, players, coaches, seasons, or games.
 */
export async function queryOrganizerDashboard(
  organizerId: number,
): Promise<AdminDashboardReport> {
  const baseUrl = process.env.BASE_URL;
  const activeSeason =
    (await prisma.season.findFirst({
      where: { organizerId, isActive: true },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: { id: true, name: true },
    })) ??
    (await prisma.season.findFirst({
      where: { organizerId },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      select: { id: true, name: true },
    }));

  const todayDate = tehranDayStart();

  const [
    entityCountsRows,
    openEditionsCount,
    registrationEditionsCount,
    liveGamesCount,
    finishedGamesInActiveSeason,
    auditReport,
    todayGameRows,
    liveGameRows,
    upcomingGameRows,
    finishedGameRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      {
        activeOrganizationsCount: bigint | number;
        activeTeamsCount: bigint | number;
        activePlayersCount: bigint | number;
        activeCoachesCount: bigint | number;
      }[]
    >`
      SELECT
        (
          SELECT COUNT(DISTINCT o.id)
          FROM league_teams lt
          INNER JOIN league_editions le ON le.id = lt.league_edition_id
          INNER JOIN teams t ON t.id = lt.team_id
          INNER JOIN organizations o ON o.id = t.organization_id
          WHERE le.organizer_id = ${organizerId}
            AND lt.status = 'ACTIVE'
            AND t.status <> 'DELETED'
            AND o.status = 'ACTIVE'
        ) AS activeOrganizationsCount,
        (
          SELECT COUNT(DISTINCT t.id)
          FROM league_teams lt
          INNER JOIN league_editions le ON le.id = lt.league_edition_id
          INNER JOIN teams t ON t.id = lt.team_id
          INNER JOIN organizations o ON o.id = t.organization_id
          WHERE le.organizer_id = ${organizerId}
            AND lt.status = 'ACTIVE'
            AND t.status = 'ACTIVE'
            AND o.status = 'ACTIVE'
        ) AS activeTeamsCount,
        (
          SELECT COUNT(DISTINCT u.id)
          FROM league_team_members ltm
          INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
          INNER JOIN league_editions le ON le.id = lt.league_edition_id
          INNER JOIN users u ON u.id = ltm.user_id
          WHERE le.organizer_id = ${organizerId}
            AND lt.status = 'ACTIVE'
            AND ltm.status = 'ACTIVE'
            AND ltm.role = 'PLAYER'
            AND u.status = 'ACTIVE'
        ) AS activePlayersCount,
        (
          SELECT COUNT(DISTINCT u.id)
          FROM league_team_members ltm
          INNER JOIN league_teams lt ON lt.id = ltm.league_team_id
          INNER JOIN league_editions le ON le.id = lt.league_edition_id
          INNER JOIN users u ON u.id = ltm.user_id
          WHERE le.organizer_id = ${organizerId}
            AND lt.status = 'ACTIVE'
            AND ltm.status = 'ACTIVE'
            AND ltm.role = 'COACH'
            AND u.status = 'ACTIVE'
        ) AS activeCoachesCount
    `,
    prisma.leagueEdition.count({ where: { organizerId, status: "ACTIVE" } }),
    prisma.leagueEdition.count({
      where: { organizerId, status: "REGISTRATION" },
    }),
    prisma.game.count({
      where: { status: "LIVE", leagueEdition: { organizerId } },
    }),
    activeSeason
      ? prisma.game.count({
          where: {
            status: "FINISHED",
            leagueEdition: {
              organizerId,
              ageCategoryCutoff: { seasonId: activeSeason.id },
            },
          },
        })
      : Promise.resolve(0),
    queryAdminAuditReport({ organizerId }, 5),
    prisma.game.findMany({
      where: {
        leagueEdition: { organizerId },
        OR: [
          { status: "LIVE" },
          {
            status: "SCHEDULED",
            scheduledDate: todayDate,
          },
        ],
      },
      orderBy: [{ scheduledTime: "asc" }, { id: "asc" }],
      take: 20,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: { status: "LIVE", leagueEdition: { organizerId } },
      orderBy: [
        { scheduledDate: { sort: "asc", nulls: "last" } },
        { scheduledTime: { sort: "asc", nulls: "last" } },
        { id: "asc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: {
        status: "SCHEDULED",
        leagueEdition: { organizerId },
        OR: [{ scheduledDate: { gte: todayDate } }, { scheduledDate: null }],
      },
      orderBy: [
        { scheduledDate: { sort: "asc", nulls: "last" } },
        { scheduledTime: { sort: "asc", nulls: "last" } },
        { id: "asc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
    prisma.game.findMany({
      where: { status: "FINISHED", leagueEdition: { organizerId } },
      orderBy: [
        { scheduledDate: { sort: "desc", nulls: "last" } },
        { scheduledTime: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: 6,
      select: DASHBOARD_GAME_SELECT,
    }),
  ]);

  const counts = entityCountsRows[0];

  return {
    activeSeason,
    overview: {
      activeOrganizationsCount: Number(counts?.activeOrganizationsCount ?? 0),
      activeTeamsCount: Number(counts?.activeTeamsCount ?? 0),
      activePlayersCount: Number(counts?.activePlayersCount ?? 0),
      activeCoachesCount: Number(counts?.activeCoachesCount ?? 0),
      openEditionsCount,
      registrationEditionsCount,
      liveGamesCount,
      finishedGamesInActiveSeason,
    },
    auditAlerts: auditReport.summary,
    todayGames: todayGameRows.map((g) => mapDashboardGame(g, baseUrl)),
    games: {
      live: liveGameRows.map((g) => mapDashboardGame(g, baseUrl)),
      upcoming: upcomingGameRows.map((g) => mapDashboardGame(g, baseUrl)),
      finished: finishedGameRows.map((g) => mapDashboardGame(g, baseUrl)),
    },
  };
}
