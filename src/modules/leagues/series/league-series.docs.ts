import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../shared/schemas.validation.ts";
import { leagueRoleEnumSchema } from "../editions/edition-summary.docs.ts";
import {
  mySeriesListQuerySchema,
  publicSeriesListQuerySchema,
  seriesIdParamSchema,
} from "./league-series.validation.ts";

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

const seasonSchema = z.object({
  id: z.number(),
  name: z.string(),
});

const latestSeasonEditionSchema = z
  .object({
    id: z.number().openapi({ example: 4 }),
    status: z.string().openapi({ example: "ACTIVE" }),
    teamsCount: z.number(),
    rosterDeadline: z.string().nullable(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
  })
  .nullable();

const seasonEditionSchema = z.object({
  id: z.number(),
  status: z.string(),
  teamsCount: z.number(),
}).nullable();

const defaultEditionSchema = z.object({
  id: z.number(),
  status: z.string(),
  season: seasonSchema,
}).nullable();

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
    latestSeason: seasonSchema.nullable(),
    latestSeasonEdition: latestSeasonEditionSchema,
    defaultEdition: defaultEditionSchema,
  })
  .openapi("LeagueSeries");

const publicNote =
  "Public endpoint. A Bearer token is optional; non-admins only see active series and non-INACTIVE editions.";

registry.registerPath({
  method: "get",
  path: "/league-series",
  tags: ["League Series"],
  summary: "List public league series",
  description:
    "Returns all visible series ordered by name then id, including series with no editions. " +
    "latestSeason is the newest active season; latestSeasonEdition is null when that series has no visible edition in it. " +
    publicNote,
  security: [],
  request: { query: publicSeriesListQuerySchema },
  responses: {
    "200": {
      description: "Public league series",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(publicSeriesSchema),
            { messageExample: messages.success.leagueSeries.list },
          ),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, "Validation failed"),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-series/{seriesId}",
  tags: ["League Series"],
  summary: "Get a league series with all active seasons",
  description: publicNote,
  security: [],
  request: { params: seriesIdParamSchema },
  responses: {
    "200": {
      description: "League series found",
      content: {
        "application/json": {
          schema: successResponseSchema(publicSeriesSchema.extend({
            seasons: z.array(z.object({
              season: z.object({
                id: z.number(),
                name: z.string(),
                startDate: z.string(),
              }),
              edition: seasonEditionSchema,
            })),
          }), {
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

const myLeagueSeriesItemSchema = z
  .object({
    series: z.object({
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
    }),
    myRoles: z
      .array(leagueRoleEnumSchema)
      .openapi({ example: ["MANAGER", "PLAYER"] }),
    myEditionsCount: z.number().openapi({ example: 3 }),
    latestMyEdition: z.object({
      id: z.number().openapi({ example: 4 }),
      status: z.string().openapi({ example: "ACTIVE" }),
      season: z.object({
        id: z.number().openapi({ example: 2 }),
        name: z.string().openapi({ example: "فصل ۱۴۰۴" }),
      }),
    }),
  })
  .openapi("MyLeagueSeries");

const myLeagueSeriesListDataSchema = z.object({
  items: z.array(myLeagueSeriesItemSchema),
  total: z.number().openapi({ example: 2 }),
  page: z.number().openapi({ example: 1 }),
  pageSize: z.number().openapi({ example: 20 }),
});

registry.registerPath({
  method: "get",
  path: "/league-series/me",
  tags: ["League Series"],
  summary: "List my league series",
  description:
    "Series in which the caller has at least one qualifying edition (same rule as GET /league-editions/me: " +
    "ACTIVE roster row, or manager of the team's organization; INACTIVE excluded). " +
    "Each item aggregates roles and edition count over the series and returns the latest qualifying edition. " +
    "Ordered by latest edition season start (newest first).",
  request: { query: mySeriesListQuerySchema },
  responses: {
    "200": {
      description: "My league series",
      content: {
        "application/json": {
          schema: successResponseSchema(myLeagueSeriesListDataSchema, {
            messageExample: messages.success.leagueSeries.myList,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: {
        "application/json": { schema: errorResponseSchema(401, "Unauthorized") },
      },
    },
  },
});
