import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../shared/schemas.validation.ts";
import { publicGameSchema } from "./games.docs.ts";
import { scheduleQuerySchema } from "./games.schedule.validation.ts";

export const crossLeagueInfoSchema = z
  .object({
    seriesId: z.number().openapi({ example: 1 }),
    seriesName: z.string().openapi({ example: "لیگ برتر" }),
    seriesLogoUrl: z.string().nullable().openapi({ example: null }),
    editionId: z.number().openapi({ example: 3 }),
    editionStatus: z.string().openapi({ example: "ACTIVE" }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 2 }),
      name: z.string().openapi({ example: "جوانان" }),
    }),
    season: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "1405" }),
    }),
  })
  .openapi("CrossLeagueInfo");

export const crossLeagueGameSchema = publicGameSchema
  .extend({
    league: crossLeagueInfoSchema,
  })
  .openapi("CrossLeagueGame");

const scheduleUpcomingResponseSchema = z.object({
  tab: z.literal("upcoming"),
  live: z.array(crossLeagueGameSchema),
  upcoming: paginatedResponseSchema(crossLeagueGameSchema),
});

const scheduleResultsResponseSchema = z.object({
  tab: z.literal("results"),
  results: paginatedResponseSchema(crossLeagueGameSchema),
});

registry.registerPath({
  method: "get",
  path: "/games/schedule",
  tags: ["Schedule"],
  summary: "Get global cross-league schedule and results (public)",
  description:
    "Returns live + upcoming games (when `tab=upcoming`) or finished results (when `tab=results`) across all public league editions, excluding inactive editions/series and draft brackets.",
  security: [],
  request: {
    query: scheduleQuerySchema,
  },
  responses: {
    "200": {
      description: "Schedule or results fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.union([scheduleUpcomingResponseSchema, scheduleResultsResponseSchema]),
            { messageExample: messages.success.game.schedule },
          ),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: {
        "application/json": { schema: errorResponseSchema(400) },
      },
    },
  },
});
