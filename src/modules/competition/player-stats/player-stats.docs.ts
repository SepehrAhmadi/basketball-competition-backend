import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { editionSummarySchema } from "../../../swagger/edition-summary.docs.ts";
import { gameIdParamSchema } from "./player-stats.validation.ts";
import { PLAYER_POSITION_ORDER } from "../../../shared/player-positions.ts";

const scoresheetTeamSchema = z.object({
  leagueTeamId: z.number().openapi({ example: 11 }),
  team: z.object({
    id: z.number().openapi({ example: 5 }),
    name: z.string().openapi({ example: "عقاب" }),
    logoUrl: z.string().nullable().openapi({ example: null }),
  }),
  organization: z
    .object({
      id: z.number().openapi({ example: 2 }),
      name: z.string().openapi({ example: "باشگاه عقاب" }),
    })
    .nullable(),
  teamStatus: z.enum(["ACTIVE", "INACTIVE", "DELETED"]).optional(),
});

export const scoresheetPublicGameSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    status: z.string().openapi({ example: "LIVE" }),
    resultType: z.string().nullable().openapi({ example: null }),
    group: z
      .object({
        id: z.number().openapi({ example: 3 }),
        name: z.string().openapi({ example: "گروه الف" }),
      })
      .nullable(),
    bracketSeries: z
      .object({
        id: z.number().openapi({ example: 4 }),
        roundNumber: z.number().openapi({ example: 1 }),
        slot: z.number().openapi({ example: 1 }),
        bestOf: z.number().openapi({ example: 3 }),
        gameNumberInSeries: z.number().nullable().openapi({ example: 1 }),
      })
      .nullable(),
    homeTeam: scoresheetTeamSchema,
    awayTeam: scoresheetTeamSchema,
    scheduledDate: z.string().nullable().openapi({ example: "1405/08/16" }),
    scheduledTime: z.string().nullable().openapi({ example: "17:00" }),
    currentPeriod: z.number().nullable().openapi({ example: 3 }),
    homeScore: z.number().nullable().openapi({ example: 68 }),
    awayScore: z.number().nullable().openapi({ example: 64 }),
    winnerLeagueTeamId: z.number().nullable().openapi({ example: null }),
    forfeitLeagueTeamId: z.number().nullable().openapi({ example: null }),
    rescheduledFrom: z
      .object({ id: z.number(), status: z.string() })
      .nullable(),
    rescheduledTo: z
      .object({ id: z.number(), status: z.string() })
      .nullable(),
  })
  .openapi("ScoresheetPublicGame");

export const quarterScoreSchema = z
  .object({
    period: z.number().openapi({ example: 1 }),
    label: z.string().openapi({ example: "Q1" }),
    homeScore: z.number().openapi({ example: 18 }),
    awayScore: z.number().openapi({ example: 16 }),
    homeFouls: z.number().openapi({ example: 3 }),
    awayFouls: z.number().openapi({ example: 4 }),
  })
  .openapi("QuarterScore");

export const boxScoreRowSchema = z
  .object({
    leagueTeamMemberId: z.number().openapi({ example: 21 }),
    userId: z.number().openapi({ example: 45 }),
    fullName: z.string().openapi({ example: "علی رضایی" }),
    photoUrl: z.string().nullable().openapi({ example: null }),
    age: z.number().nullable().openapi({ example: 23 }),
    positions: z
      .array(z.enum(PLAYER_POSITION_ORDER))
      .openapi({ example: ["PG"] }),
    height: z.number().nullable().openapi({ example: 185 }),
    jerseyNumber: z.number().nullable().openapi({ example: 7 }),
    isStarter: z.boolean().openapi({ example: true }),
    isOnCourt: z.boolean().openapi({ example: true }),
    fg2m: z.number().openapi({ example: 4 }),
    fg2a: z.number().openapi({ example: 7 }),
    fg3m: z.number().openapi({ example: 3 }),
    fg3a: z.number().openapi({ example: 6 }),
    ftm: z.number().openapi({ example: 1 }),
    fta: z.number().openapi({ example: 1 }),
    orb: z.number().openapi({ example: 1 }),
    drb: z.number().openapi({ example: 4 }),
    ast: z.number().openapi({ example: 4 }),
    stl: z.number().openapi({ example: 2 }),
    blk: z.number().openapi({ example: 0 }),
    tov: z.number().openapi({ example: 1 }),
    pf: z.number().openapi({ example: 2 }),
    points: z.number().openapi({ example: 18 }),
    fgm: z.number().openapi({ example: 7 }),
    fga: z.number().openapi({ example: 13 }),
    trb: z.number().openapi({ example: 5 }),
    fgPct: z.number().nullable().openapi({ example: 53.8 }),
    fg2Pct: z.number().nullable().openapi({ example: 57.1 }),
    fg3Pct: z.number().nullable().openapi({ example: 50 }),
    ftPct: z.number().nullable().openapi({ example: 100 }),
    eff: z.number().openapi({ example: 22 }),
  })
  .openapi("BoxScoreRow");

export const teamStatTotalsSchema = z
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
    currentPeriodFouls: z.number().nullable(),
  })
  .openapi("TeamStatTotals");

const publicScoresheetSchema = z
  .object({
    edition: editionSummarySchema,
    game: scoresheetPublicGameSchema,
    quarterScores: z.array(quarterScoreSchema),
    onCourt: z.object({
      home: z.array(boxScoreRowSchema),
      away: z.array(boxScoreRowSchema),
    }),
    teamStats: z.object({
      home: teamStatTotalsSchema,
      away: teamStatTotalsSchema,
    }),
    boxScore: z.object({
      home: z.array(boxScoreRowSchema),
      away: z.array(boxScoreRowSchema),
    }),
  })
  .openapi("PublicScoresheet");

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/games/{gameId}/scoresheet",
  tags: ["League Games"],
  summary: "Get game scoresheet and box score (public)",
  description:
    "Public scoresheet for a game: scoreboard, quarter breakdown, on-court 5 (when LIVE), " +
    "team totals comparison, and player box scores. Admin-only fields are omitted.",
  security: [],
  request: { params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Scoresheet fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicScoresheetSchema, {
            messageExample: messages.success.scoresheet.found,
          }),
        },
      },
    },
    "404": {
      description: "League or game not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.game.notFound),
        },
      },
    },
  },
});
