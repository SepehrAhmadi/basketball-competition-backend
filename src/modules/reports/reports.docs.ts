import { z } from "zod";
import { messages } from "../../language/message.ts";
import { registry } from "../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../shared/schemas.validation.ts";
import {
  derivedStatTotalsSchema,
  perGameStatAveragesSchema,
} from "../teams/public/teams.public.docs.ts";
import {
  publicPlayerLeadersQuerySchema,
  publicRecordsQuerySchema,
  publicTeamLeadersQuerySchema,
} from "./reports.validation.ts";

export const playerLeaderItemSchema = z
  .object({
    rank: z.number(),
    userId: z.number(),
    fullName: z.string(),
    photoUrl: z.string().nullable(),
    team: z
      .object({
        id: z.number(),
        name: z.string(),
        logoUrl: z.string().nullable(),
        organization: z.object({ id: z.number(), name: z.string() }),
      })
      .nullable(),
    gamesPlayed: z.number(),
    gamesStarted: z.number(),
    metricValue: z.number(),
    perGame: perGameStatAveragesSchema,
    totals: derivedStatTotalsSchema,
  })
  .openapi("PlayerLeaderItem");

export const teamSummaryStatsSchema = z.object({
  gamesPlayed: z.number(),
  wins: z.number(),
  losses: z.number(),
  winPct: z.number().nullable(),
  forfeitLosses: z.number(),
  pointsFor: z.number(),
  pointsAgainst: z.number(),
  ppgFor: z.number(),
  ppgAgainst: z.number(),
  pointDiff: z.number(),
  boxScoreGames: z.number(),
  totals: derivedStatTotalsSchema,
  perGame: perGameStatAveragesSchema,
});

export const teamLeaderItemSchema = z
  .object({
    rank: z.number(),
    teamId: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    organization: z.object({ id: z.number(), name: z.string() }),
    ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
    metricValue: z.number(),
    summary: teamSummaryStatsSchema,
  })
  .openapi("TeamLeaderItem");

const singleGamePlayerRecordSchema = z.object({
  userId: z.number(),
  fullName: z.string(),
  photoUrl: z.string().nullable(),
  team: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  opponent: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  gameId: z.number(),
  leagueEditionId: z.number(),
  scheduledDate: z.string().nullable(),
  league: z.object({
    seriesId: z.number(),
    seriesName: z.string(),
    ageCategory: z.object({ id: z.number(), name: z.string() }),
    season: z.object({ id: z.number(), name: z.string() }),
  }),
  value: z.number(),
});

const singleGameMatchRecordSchema = z.object({
  gameId: z.number(),
  leagueEditionId: z.number(),
  scheduledDate: z.string().nullable(),
  scheduledTime: z.string().nullable(),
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
  homeScore: z.number(),
  awayScore: z.number(),
  totalPoints: z.number(),
  margin: z.number(),
  league: z.object({
    seriesId: z.number(),
    seriesName: z.string(),
    ageCategory: z.object({ id: z.number(), name: z.string() }),
    season: z.object({ id: z.number(), name: z.string() }),
  }),
});

const singleGameTeamRecordSchema = z.object({
  team: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  opponent: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  teamScore: z.number().nullable(),
  opponentScore: z.number().nullable(),
  gameId: z.number(),
  leagueEditionId: z.number(),
  scheduledDate: z.string().nullable(),
  league: z.object({
    seriesId: z.number(),
    seriesName: z.string(),
    ageCategory: z.object({ id: z.number(), name: z.string() }),
    season: z.object({ id: z.number(), name: z.string() }),
  }),
  value: z.number(),
});

export const recordsReportSchema = z
  .object({
    playerHighs: z.object({
      mostPoints: singleGamePlayerRecordSchema.nullable(),
      mostRebounds: singleGamePlayerRecordSchema.nullable(),
      mostAssists: singleGamePlayerRecordSchema.nullable(),
      mostSteals: singleGamePlayerRecordSchema.nullable(),
      mostBlocks: singleGamePlayerRecordSchema.nullable(),
      mostThreePointers: singleGamePlayerRecordSchema.nullable(),
      highestEfficiency: singleGamePlayerRecordSchema.nullable(),
    }),
    gameHighs: z.object({
      highestScoringGame: singleGameMatchRecordSchema.nullable(),
      closestGame: singleGameMatchRecordSchema.nullable(),
      largestMarginGame: singleGameMatchRecordSchema.nullable(),
      mostTeamRebounds: singleGameTeamRecordSchema.nullable(),
    }),
  })
  .openapi("RecordsReport");

registry.registerPath({
  method: "get",
  path: "/reports/leaders/players",
  tags: ["Reports"],
  summary: "Get ranked player leaders (supports organizer, province/city, date range; seasonId requires organizerId)",
  security: [],
  request: { query: publicPlayerLeadersQuerySchema },
  responses: {
    "200": {
      description: "Player leaders fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(playerLeaderItemSchema),
            { messageExample: messages.success.reports.playerLeaders },
          ),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/reports/leaders/teams",
  tags: ["Reports"],
  summary: "Get ranked team leaders (supports organizer, province/city, date range; seasonId requires organizerId)",
  security: [],
  request: { query: publicTeamLeadersQuerySchema },
  responses: {
    "200": {
      description: "Team leaders fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(teamLeaderItemSchema),
            { messageExample: messages.success.reports.teamLeaders },
          ),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/reports/records",
  tags: ["Reports"],
  summary: "Get single-game player and match records in scope (seasonId requires organizerId)",
  security: [],
  request: { query: publicRecordsQuerySchema },
  responses: {
    "200": {
      description: "Records fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(recordsReportSchema, {
            messageExample: messages.success.reports.records,
          }),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
  },
});
