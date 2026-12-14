import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../shared/schemas.validation.ts";
import { PLAYER_POSITION_ORDER } from "../../../shared/player-positions.ts";
import {
  derivedStatTotalsSchema,
  perGameStatAveragesSchema,
} from "../../teams/public/teams.public.docs.ts";
import {
  recordsReportSchema,
  teamSummaryStatsSchema,
} from "../reports.docs.ts";
import {
  adminAuditReportQuerySchema,
  adminCompetitionsReportQuerySchema,
  adminOrganizationsReportQuerySchema,
  adminPlayerGameLogParamSchema,
  adminPlayerGameLogQuerySchema,
  adminPlayersReportQuerySchema,
  adminTeamDetailParamSchema,
  adminTeamDetailQuerySchema,
  adminTeamsReportQuerySchema,
} from "./reports.admin.validation.ts";

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");

const adminPlayerReportRowSchema = z
  .object({
    userId: z.number(),
    fullName: z.string(),
    photoUrl: z.string().nullable(),
    positions: z.array(z.enum(PLAYER_POSITION_ORDER)),
    team: z
      .object({
        id: z.number(),
        name: z.string(),
        logoUrl: z.string().nullable(),
      })
      .nullable(),
    organization: z.object({ id: z.number(), name: z.string() }).nullable(),
    ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
    gamesPlayed: z.number(),
    gamesStarted: z.number(),
    totals: derivedStatTotalsSchema,
    perGame: perGameStatAveragesSchema,
  })
  .openapi("AdminPlayerReportRow");

const adminTeamReportRowSchema = z
  .object({
    teamId: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    status: z.string(),
    organization: z.object({ id: z.number(), name: z.string() }),
    ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
    summary: teamSummaryStatsSchema,
  })
  .openapi("AdminTeamReportRow");

const adminOrgReportRowSchema = z
  .object({
    organizationId: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    city: z.string().nullable(),
    status: z.string(),
    activeTeamsCount: z.number(),
    editionsCount: z.number(),
    playersCount: z.number(),
    coachesCount: z.number(),
    gamesPlayed: z.number(),
    wins: z.number(),
    losses: z.number(),
    forfeitLosses: z.number(),
    winPct: z.number().nullable(),
  })
  .openapi("AdminOrganizationReportRow");

const auditGameItemSchema = z.object({
  gameId: z.number(),
  leagueEditionId: z.number(),
  status: z.string(),
  resultType: z.string().nullable(),
  scheduledDate: z.string().nullable(),
  scheduledTime: z.string().nullable(),
  homeScore: z.number().nullable(),
  awayScore: z.number().nullable(),
  homeTeam: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  awayTeam: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  league: z.object({
    seriesId: z.number(),
    seriesName: z.string(),
    ageCategory: z.object({ id: z.number(), name: z.string() }),
    season: z.object({ id: z.number(), name: z.string() }),
  }),
});

const adminDashboardSchema = z
  .object({
    activeSeason: z.object({ id: z.number(), name: z.string() }).nullable(),
    overview: z.object({
      activeOrganizationsCount: z.number(),
      activeTeamsCount: z.number(),
      activePlayersCount: z.number(),
      activeCoachesCount: z.number(),
      openEditionsCount: z.number(),
      registrationEditionsCount: z.number(),
      liveGamesCount: z.number(),
      finishedGamesInActiveSeason: z.number(),
    }),
    auditAlerts: z.object({
      finishedWithoutStatsCount: z.number(),
      scoreMismatchesCount: z.number(),
      overdueScheduledCount: z.number(),
      forfeitsCount: z.number(),
    }),
    todayGames: z.array(auditGameItemSchema),
    games: z.object({
      live: z.array(auditGameItemSchema),
      upcoming: z.array(auditGameItemSchema),
      finished: z.array(auditGameItemSchema),
    }),
  })
  .openapi("AdminDashboardReport");

const adminAuditReportSchema = z
  .object({
    summary: z.object({
      finishedWithoutStatsCount: z.number(),
      scoreMismatchesCount: z.number(),
      overdueScheduledCount: z.number(),
      forfeitsCount: z.number(),
    }),
    finishedWithoutStats: z.array(auditGameItemSchema),
    scoreMismatches: z.array(
      auditGameItemSchema.extend({
        homeStatsPoints: z.number(),
        awayStatsPoints: z.number(),
      }),
    ),
    overdueScheduled: z.array(auditGameItemSchema),
    forfeits: z.array(
      auditGameItemSchema.extend({
        forfeitTeam: z.object({ id: z.number(), name: z.string() }).nullable(),
      }),
    ),
    highFoulPlayers: z.array(
      z.object({
        userId: z.number(),
        fullName: z.string(),
        photoUrl: z.string().nullable(),
        team: z.object({ id: z.number(), name: z.string() }).nullable(),
        gamesPlayed: z.number(),
        totalFouls: z.number(),
        foulsPerGame: z.number(),
      }),
    ),
  })
  .openapi("AdminAuditReport");

const adminCompetitionsReportSchema = z
  .object({
    gamesSummary: z.object({
      total: z.number(),
      scheduled: z.number(),
      live: z.number(),
      finished: z.number(),
      finishedNormal: z.number(),
      finishedForfeit: z.number(),
      canceled: z.number(),
      completionPct: z.number().nullable(),
    }),
    scoringSummary: z.object({
      totalPointsScored: z.number(),
      avgTotalPointsPerGame: z.number(),
      avgWinningMargin: z.number(),
      avgFgPct: z.number().nullable(),
      avgFg3Pct: z.number().nullable(),
      avgFtPct: z.number().nullable(),
    }),
    editions: z.array(
      z.object({
        editionId: z.number(),
        status: z.string(),
        series: z.object({
          id: z.number(),
          name: z.string(),
          logoUrl: z.string().nullable(),
        }),
        ageCategory: z.object({ id: z.number(), name: z.string() }),
        season: z.object({ id: z.number(), name: z.string() }),
        teamsCount: z.number(),
        totalGames: z.number(),
        scheduledGames: z.number(),
        liveGames: z.number(),
        finishedGames: z.number(),
        forfeitGames: z.number(),
        canceledGames: z.number(),
      }),
    ),
    records: recordsReportSchema,
  })
  .openapi("AdminCompetitionsReport");

registry.registerPath({
  method: "get",
  path: "/admin/reports/dashboard",
  tags: ["Admin Reports"],
  summary: "Get admin dashboard KPIs, audit alerts, and today's games",
  request: {},
  responses: {
    "200": {
      description: "Dashboard report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminDashboardSchema, {
            messageExample: messages.success.reports.dashboard,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/players",
  tags: ["Admin Reports"],
  summary: "Get sortable, filterable player analytics table (perGame or total)",
  request: { query: adminPlayersReportQuerySchema },
  responses: {
    "200": {
      description: "Player analytics fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(adminPlayerReportRowSchema).extend({
              mode: z.enum(["perGame", "total"]),
            }),
            { messageExample: messages.success.reports.adminPlayers },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/players/{userId}/game-log",
  tags: ["Admin Reports"],
  summary: "Get game-by-game log for a player within report filters",
  request: {
    params: adminPlayerGameLogParamSchema,
    query: adminPlayerGameLogQuerySchema,
  },
  responses: {
    "200": {
      description: "Player game log fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(z.record(z.unknown())),
            { messageExample: messages.success.user.gameLog },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "User not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.user.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/teams",
  tags: ["Admin Reports"],
  summary: "Get sortable, filterable team analytics table",
  request: { query: adminTeamsReportQuerySchema },
  responses: {
    "200": {
      description: "Team analytics fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(adminTeamReportRowSchema).extend({
              mode: z.enum(["perGame", "total"]),
            }),
            { messageExample: messages.success.reports.adminTeams },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/teams/{teamId}/detail",
  tags: ["Admin Reports"],
  summary: "Get detailed team report with player breakdown and games",
  request: {
    params: adminTeamDetailParamSchema,
    query: adminTeamDetailQuerySchema,
  },
  responses: {
    "200": {
      description: "Team detail report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.reports.adminTeamDetail,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.team.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/competitions",
  tags: ["Admin Reports"],
  summary: "Get competitions progress, scoring averages, edition breakdown, and records",
  request: { query: adminCompetitionsReportQuerySchema },
  responses: {
    "200": {
      description: "Competitions report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminCompetitionsReportSchema, {
            messageExample: messages.success.reports.adminCompetitions,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/organizations",
  tags: ["Admin Reports"],
  summary: "Get organizations participation and win/loss report",
  request: { query: adminOrganizationsReportQuerySchema },
  responses: {
    "200": {
      description: "Organizations report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(adminOrgReportRowSchema),
            { messageExample: messages.success.reports.adminOrganizations },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/reports/audit",
  tags: ["Admin Reports"],
  summary: "Get operational data-health and audit report",
  request: { query: adminAuditReportQuerySchema },
  responses: {
    "200": {
      description: "Audit report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminAuditReportSchema, {
            messageExample: messages.success.reports.adminAudit,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});
