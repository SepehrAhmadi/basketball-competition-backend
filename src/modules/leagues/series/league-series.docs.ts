import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { seriesIdParamSchema } from "./league-series.validation.ts";

export const leagueSeriesSummarySchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "ستارگان" }),
    logoUrl: z.string().nullable().openapi({
      example: "/uploads/league-series/series-1.png",
      description: "Absolute public URL built from BASE_URL",
    }),
  })
  .openapi("LeagueSeriesSummary");

const latestEditionSchema = z
  .object({
    id: z.number().openapi({ example: 4 }),
    status: z.string().openapi({ example: "ACTIVE" }),
    season: z.object({
      id: z.number().openapi({ example: 2 }),
      name: z.string().openapi({ example: "فصل ۱۴۰۴" }),
    }),
  })
  .nullable();

const publicSeriesSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "ستارگان" }),
    logoUrl: z.string().nullable().openapi({
      example: "/uploads/league-series/series-1.png",
      description: "Absolute public URL built from BASE_URL",
    }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 3 }),
      name: z.string().openapi({ example: "نوجوانان" }),
    }),
    editionsCount: z.number().openapi({ example: 2 }),
    latestEdition: latestEditionSchema,
  })
  .openapi("LeagueSeries");

const publicNote =
  "Public endpoint. A Bearer token is optional; for non-admins INACTIVE editions are not counted and may leave `latestEdition` null.";

registry.registerPath({
  method: "get",
  path: "/league-series/{seriesId}",
  tags: ["League Series"],
  summary: "Get a league series with its latest edition",
  description: publicNote,
  security: [],
  request: { params: seriesIdParamSchema },
  responses: {
    "200": {
      description: "League series found",
      content: {
        "application/json": {
          schema: successResponseSchema(publicSeriesSchema, {
            messageExample: messages.success.leagueSeries.found,
          }),
        },
      },
    },
    "404": {
      description: "League series not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            404,
            messages.error.leagueSeries.notFound,
          ),
        },
      },
    },
  },
});
