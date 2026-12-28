import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../shared/schemas.validation.ts";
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
} from "../admin/reports.admin.validation.ts";

const TAG = "Organizer - Reports";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, "Not Found");

const organizerPlayerReportRowSchema = z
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
  .openapi("OrganizerPlayerReportRow");

const organizerTeamReportRowSchema = z
  .object({
    teamId: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    status: z.string(),
    organization: z.object({ id: z.number(), name: z.string() }),
    ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
    summary: teamSummaryStatsSchema,
  })
  .openapi("OrganizerTeamReportRow");

const organizerOrgReportRowSchema = z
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
  .openapi("OrganizerOrganizationReportRow");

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

const organizerAuditReportSchema = z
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
  .openapi("OrganizerAuditReport");

const organizerCompetitionsReportSchema = z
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
  .openapi("OrganizerCompetitionsReport");

registry.registerPath({
  method: "get",
  path: "/organizer/reports/players",
  tags: [TAG],
  summary: "Get tenant-scoped player analytics report",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminPlayersReportQuerySchema,
  },
  responses: {
    "200": {
      description: "Player analytics fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerPlayerReportRowSchema).extend({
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
  path: "/organizer/reports/players/{userId}/game-log",
  tags: [TAG],
  summary: "Get tenant-scoped game-by-game stats log for a player",
  request: {
    headers: organizerIdHeaderSchema,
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
    "404": { description: "Player not found in organizer", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/reports/teams",
  tags: [TAG],
  summary: "Get tenant-scoped team analytics report",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminTeamsReportQuerySchema,
  },
  responses: {
    "200": {
      description: "Team analytics fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerTeamReportRowSchema).extend({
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
  path: "/organizer/reports/teams/{teamId}/detail",
  tags: [TAG],
  summary: "Get tenant-scoped detail report for a participating team",
  request: {
    headers: organizerIdHeaderSchema,
    params: adminTeamDetailParamSchema,
    query: adminTeamDetailQuerySchema,
  },
  responses: {
    "200": {
      description: "Team detail fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({
              team: z.record(z.unknown()),
              summary: teamSummaryStatsSchema,
              players: z.array(organizerPlayerReportRowSchema),
              games: z.array(z.record(z.unknown())),
            }),
            { messageExample: messages.success.reports.adminTeamDetail },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team not found in organizer", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/reports/competitions",
  tags: [TAG],
  summary: "Get tenant-scoped competitions report",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminCompetitionsReportQuerySchema,
  },
  responses: {
    "200": {
      description: "Competitions report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerCompetitionsReportSchema, {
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
  path: "/organizer/reports/organizations",
  tags: [TAG],
  summary: "Get clubs participating in this organizer's competitions",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminOrganizationsReportQuerySchema,
  },
  responses: {
    "200": {
      description: "Organizations report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerOrgReportRowSchema),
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
  path: "/organizer/reports/audit",
  tags: [TAG],
  summary: "Get tenant-scoped data-integrity audit report",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminAuditReportQuerySchema,
  },
  responses: {
    "200": {
      description: "Audit report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerAuditReportSchema, {
            messageExample: messages.success.reports.adminAudit,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbiddenError } } },
  },
});
