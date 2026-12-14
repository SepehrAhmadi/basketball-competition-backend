import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import {
  idParamSchema,
  paginatedResponseSchema,
} from "../../../../shared/schemas.validation.ts";
import {
  availableScopesSchema,
  derivedStatTotalsSchema,
  perGameStatAveragesSchema,
} from "../../../teams/public/teams.public.docs.ts";
import { PLAYER_POSITION_ORDER } from "../../../../shared/player-positions.ts";
import {
  publicUserGameLogQuerySchema,
  publicUserScopeQuerySchema,
} from "./users.public.validation.ts";

const publicUserProfileSchema = z
  .object({
    id: z.number(),
    fullName: z.string(),
    photoUrl: z.string().nullable(),
    age: z.number().nullable(),
    roles: z.array(z.enum(["COACH", "PLAYER", "REFEREE"])),
    player: z
      .object({
        positions: z.array(z.enum(PLAYER_POSITION_ORDER)),
        height: z.number().nullable(),
      })
      .nullable(),
    coach: z.object({ degree: z.string() }).nullable(),
    referee: z.object({ licenseLevel: z.string() }).nullable(),
    managedOrganizations: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        logoUrl: z.string().nullable(),
        city: z.string().nullable(),
      }),
    ),
    careerHistory: z.array(
      z.object({
        season: z.object({
          id: z.number(),
          name: z.string(),
          isActive: z.boolean(),
        }),
        role: z.enum(["COACH", "PLAYER"]),
        jerseyNumber: z.number().nullable(),
        isHeadCoach: z.boolean(),
        team: z.object({
          id: z.number(),
          name: z.string(),
          logoUrl: z.string().nullable(),
          ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
        }),
        organization: z.object({ id: z.number(), name: z.string() }),
      }),
    ),
    hasPlayerStats: z.boolean(),
    availableScopes: availableScopesSchema,
  })
  .openapi("PublicUserProfile");

const publicPlayerStatsSchema = z
  .object({
    gamesPlayed: z.number(),
    gamesStarted: z.number(),
    totals: derivedStatTotalsSchema,
    perGame: perGameStatAveragesSchema,
  })
  .openapi("PublicPlayerStats");

const playerGameLogItemSchema = z
  .object({
    gameId: z.number(),
    leagueEditionId: z.number(),
    scheduledDate: z.string().nullable(),
    scheduledTime: z.string().nullable(),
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
    isHome: z.boolean(),
    teamScore: z.number().nullable(),
    opponentScore: z.number().nullable(),
    result: z.enum(["W", "L"]).nullable(),
    league: z.object({
      seriesId: z.number(),
      seriesName: z.string(),
      editionId: z.number(),
      ageCategory: z.object({ id: z.number(), name: z.string() }),
      season: z.object({ id: z.number(), name: z.string() }),
    }),
    isStarter: z.boolean(),
    stats: derivedStatTotalsSchema,
  })
  .openapi("PlayerGameLogItem");

registry.registerPath({
  method: "get",
  path: "/public/users/{id}",
  tags: ["Public Profiles"],
  summary: "Get public sports profile for a user (no PII)",
  security: [],
  request: { params: idParamSchema },
  responses: {
    "200": {
      description: "Public user profile fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicUserProfileSchema, {
            messageExample: messages.success.user.publicProfile,
          }),
        },
      },
    },
    "404": {
      description: "User not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.user.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/public/users/{id}/stats",
  tags: ["Public Profiles"],
  summary: "Get aggregated player stats filterable by season, age category, series, or edition",
  security: [],
  request: { params: idParamSchema, query: publicUserScopeQuerySchema },
  responses: {
    "200": {
      description: "Public player stats fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicPlayerStatsSchema, {
            messageExample: messages.success.user.stats,
          }),
        },
      },
    },
    "404": {
      description: "User not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.user.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/public/users/{id}/game-log",
  tags: ["Public Profiles"],
  summary: "Get paginated game-by-game log for a player",
  security: [],
  request: { params: idParamSchema, query: publicUserGameLogQuerySchema },
  responses: {
    "200": {
      description: "Player game log fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(playerGameLogItemSchema),
            { messageExample: messages.success.user.gameLog },
          ),
        },
      },
    },
    "404": {
      description: "User not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.user.notFound),
        },
      },
    },
  },
});
