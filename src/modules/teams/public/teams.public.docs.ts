import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  idParamSchema,
  paginatedResponseSchema,
} from "../../../shared/schemas.validation.ts";
import { PLAYER_POSITION_ORDER } from "../../../shared/player-positions.ts";
import { crossLeagueGameSchema } from "../../competition/games/games.schedule.docs.ts";
import {
  publicTeamGamesQuerySchema,
  publicTeamRosterQuerySchema,
  publicTeamScopeQuerySchema,
} from "./teams.public.validation.ts";

export const availableScopesSchema = z
  .object({
    seasons: z.array(z.object({ id: z.number(), name: z.string() })),
    ageCategories: z.array(z.object({ id: z.number(), name: z.string() })),
    series: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        ageCategoryId: z.number(),
      }),
    ),
    editions: z.array(
      z.object({
        id: z.number(),
        seriesId: z.number(),
        seriesName: z.string(),
        seasonId: z.number(),
        seasonName: z.string(),
        ageCategoryId: z.number(),
        ageCategoryName: z.string(),
        status: z.string(),
      }),
    ),
  })
  .openapi("AvailableScopes");

export const derivedStatTotalsSchema = z
  .object({
    fg2m: z.number(),
    fg2a: z.number(),
    fg3m: z.number(),
    fg3a: z.number(),
    ftm: z.number(),
    fta: z.number(),
    orb: z.number(),
    drb: z.number(),
    ast: z.number(),
    stl: z.number(),
    blk: z.number(),
    tov: z.number(),
    pf: z.number(),
    points: z.number(),
    fgm: z.number(),
    fga: z.number(),
    trb: z.number(),
    fgPct: z.number().nullable(),
    fg2Pct: z.number().nullable(),
    fg3Pct: z.number().nullable(),
    ftPct: z.number().nullable(),
    eff: z.number(),
  })
  .openapi("DerivedStatTotals");

export const perGameStatAveragesSchema = z
  .object({
    points: z.number(),
    fgm: z.number(),
    fga: z.number(),
    fg2m: z.number(),
    fg2a: z.number(),
    fg3m: z.number(),
    fg3a: z.number(),
    ftm: z.number(),
    fta: z.number(),
    orb: z.number(),
    drb: z.number(),
    trb: z.number(),
    ast: z.number(),
    stl: z.number(),
    blk: z.number(),
    tov: z.number(),
    pf: z.number(),
    eff: z.number(),
  })
  .openapi("PerGameStatAverages");

const teamTopPlayerHighlightSchema = z.object({
  userId: z.number(),
  fullName: z.string(),
  photoUrl: z.string().nullable(),
  gamesPlayed: z.number(),
  perGameValue: z.number(),
  totalValue: z.number(),
});

const publicTeamProfileSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    foundedDate: z.string().nullable(),
    organization: z.object({
      id: z.number(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      city: z.string().nullable(),
    }),
    ageCategory: z.object({ id: z.number(), name: z.string() }).nullable(),
    recentForm: z.array(z.enum(["W", "L"])),
    availableScopes: availableScopesSchema,
  })
  .openapi("PublicTeamProfile");

const publicTeamStatsSchema = z
  .object({
    summary: z.object({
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
    }),
    topPlayers: z.object({
      topScorer: teamTopPlayerHighlightSchema.nullable(),
      topRebounder: teamTopPlayerHighlightSchema.nullable(),
      topAssister: teamTopPlayerHighlightSchema.nullable(),
      topEff: teamTopPlayerHighlightSchema.nullable(),
    }),
  })
  .openapi("PublicTeamStats");

const publicTeamRosterSchema = z
  .object({
    season: z
      .object({ id: z.number(), name: z.string(), isActive: z.boolean() })
      .nullable(),
    availableSeasons: z.array(
      z.object({ id: z.number(), name: z.string(), isActive: z.boolean() }),
    ),
    coaches: z.array(
      z.object({
        userId: z.number(),
        fullName: z.string(),
        photoUrl: z.string().nullable(),
        isHeadCoach: z.boolean(),
        degree: z.string().nullable(),
      }),
    ),
    players: z.array(
      z.object({
        userId: z.number(),
        fullName: z.string(),
        photoUrl: z.string().nullable(),
        age: z.number().nullable(),
        jerseyNumber: z.number().nullable(),
        positions: z.array(z.enum(PLAYER_POSITION_ORDER)),
        height: z.number().nullable(),
      }),
    ),
  })
  .openapi("PublicTeamRoster");

registry.registerPath({
  method: "get",
  path: "/public/teams/{id}",
  tags: ["Public Profiles"],
  summary: "Get public team profile with recent form and available filter scopes",
  security: [],
  request: { params: idParamSchema },
  responses: {
    "200": {
      description: "Public team profile fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicTeamProfileSchema, {
            messageExample: messages.success.team.found,
          }),
        },
      },
    },
    "404": {
      description: "Team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.team.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/public/teams/{id}/stats",
  tags: ["Public Profiles"],
  summary: "Get aggregated team stats filterable by season, age category, series, or edition",
  security: [],
  request: { params: idParamSchema, query: publicTeamScopeQuerySchema },
  responses: {
    "200": {
      description: "Public team stats fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicTeamStatsSchema, {
            messageExample: messages.success.team.stats,
          }),
        },
      },
    },
    "404": {
      description: "Team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.team.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/public/teams/{id}/games",
  tags: ["Public Profiles"],
  summary: "List team's public games filterable by tab and scope",
  security: [],
  request: { params: idParamSchema, query: publicTeamGamesQuerySchema },
  responses: {
    "200": {
      description: "Public team games fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(crossLeagueGameSchema),
            { messageExample: messages.success.team.games },
          ),
        },
      },
    },
    "404": {
      description: "Team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.team.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/public/teams/{id}/roster",
  tags: ["Public Profiles"],
  summary: "Get team public roster by season (no PII)",
  security: [],
  request: { params: idParamSchema, query: publicTeamRosterQuerySchema },
  responses: {
    "200": {
      description: "Public team roster fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicTeamRosterSchema, {
            messageExample: messages.success.team.rosterList,
          }),
        },
      },
    },
    "404": {
      description: "Team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.team.notFound),
        },
      },
    },
  },
});
