import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { editionSummarySchema } from "../../../swagger/edition-summary.docs.ts";
import { editionIdParamSchema } from "./brackets.validation.ts";

export const bracketTeamSummarySchema = z
  .object({
    id: z.number().openapi({ example: 5 }),
    name: z.string().openapi({ example: "عقاب" }),
    logoUrl: z.string().nullable().openapi({ example: null }),
  })
  .openapi("BracketTeamSummary");

export const bracketOrganizationSummarySchema = z
  .object({
    id: z.number().openapi({ example: 2 }),
    name: z.string().openapi({ example: "باشگاه عقاب" }),
  })
  .nullable();

export const bracketSeedEntrySchema = z
  .object({
    seed: z.number().openapi({ example: 1 }),
    leagueTeamId: z.number().openapi({ example: 10 }),
    team: bracketTeamSummarySchema,
    organization: bracketOrganizationSummarySchema,
    teamStatus: z
      .enum(["ACTIVE", "INACTIVE", "DELETED"])
      .optional()
      .openapi({
        example: "ACTIVE",
        description: "Present only for FINISHED leagues.",
      }),
    isBye: z.boolean().openapi({ example: true }),
    entrySeriesId: z.number().openapi({ example: 5 }),
    entrySlot: z.enum(["A", "B"]).openapi({ example: "A" }),
  })
  .openapi("BracketSeedEntry");

export const publicBracketSlotSchema = z
  .object({
    leagueTeamId: z.number().nullable().openapi({ example: 14 }),
    seed: z.number().nullable().openapi({ example: 4 }),
    team: bracketTeamSummarySchema.nullable(),
    organization: bracketOrganizationSummarySchema,
    teamStatus: z
      .enum(["ACTIVE", "INACTIVE", "DELETED"])
      .optional()
      .openapi({
        example: "ACTIVE",
        description: "Present only for FINISHED leagues.",
      }),
    isBye: z.boolean().openapi({ example: false }),
    fromSeriesId: z.number().nullable().openapi({ example: null }),
  })
  .openapi("PublicBracketSlot");

export const publicBracketSeriesSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    roundNumber: z.number().openapi({ example: 1 }),
    slot: z.number().openapi({ example: 1 }),
    status: z
      .enum(["PENDING", "READY", "IN_PROGRESS", "FINISHED"])
      .openapi({ example: "READY" }),
    bestOf: z.number().openapi({ example: 3 }),
    winsA: z.number().openapi({ example: 0 }),
    winsB: z.number().openapi({ example: 0 }),
    winnerLeagueTeamId: z.number().nullable().openapi({ example: null }),
    nextSeriesId: z.number().nullable().openapi({ example: 5 }),
    feedsIntoSlot: z.enum(["A", "B"]).nullable().openapi({ example: "B" }),
    gamesCount: z.number().openapi({ example: 0 }),
    teamA: publicBracketSlotSchema,
    teamB: publicBracketSlotSchema,
  })
  .openapi("PublicBracketSeries");

const publicBracketRoundSchema = z
  .object({
    roundNumber: z.number().openapi({ example: 1 }),
    bestOf: z.number().openapi({ example: 1 }),
    series: z.array(publicBracketSeriesSchema),
  })
  .openapi("PublicBracketRound");

const publicBracketSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    status: z.enum(["DRAFT", "PUBLISHED"]).openapi({ example: "PUBLISHED" }),
    size: z.number().openapi({ example: 8 }),
    totalRounds: z.number().openapi({ example: 3 }),
    seeds: z.array(bracketSeedEntrySchema),
    rounds: z.array(publicBracketRoundSchema),
  })
  .openapi("PublicBracket");

const publicBracketResponseSchema = z
  .object({
    edition: editionSummarySchema,
    bracket: z.union([publicBracketSchema, z.null()]),
  })
  .openapi("PublicBracketResponse");

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/bracket",
  tags: ["League Bracket"],
  summary: "Get knockout bracket of a league (public)",
  description:
    "Returns `{ edition, bracket }`. `bracket` is `null` when no bracket " +
    "exists or its status is still `DRAFT`. Public endpoint. A Bearer token " +
    "is optional.",
  security: [],
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Bracket fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicBracketResponseSchema, {
            messageExample: messages.success.bracket.publicFound,
          }),
        },
      },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});
