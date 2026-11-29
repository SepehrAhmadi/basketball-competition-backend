import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import {
  adminLeagueSeriesListQuerySchema,
  createLeagueSeriesSchema,
  updateLeagueSeriesSchema,
} from "./league-series.admin.validation.ts";
import { seriesIdParamSchema } from "../league-series.validation.ts";

const adminSeriesSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "ÃƒËœÃ‚Â³ÃƒËœÃ‚ÂªÃƒËœÃ‚Â§ÃƒËœÃ‚Â±ÃƒÅ¡Ã‚Â¯ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Â " }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 3 }),
      name: z.string().openapi({ example: "Ãƒâ„¢Ã¢â‚¬Â Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â¬Ãƒâ„¢Ã‹â€ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Â ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Â " }),
    }),
    editionsCount: z.number().openapi({ example: 2 }),
    deleteLock: advisorySchema.nullable(),
    createdAt: z.date().openapi({ example: "2026-01-01T10:00:00.000Z" }),
    updatedAt: z.date().openapi({ example: "2026-01-01T10:00:00.000Z" }),
  })
  .openapi("AdminLeagueSeries");

const seriesListDataSchema = z.object({
  items: z.array(adminSeriesSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/admin/league-series",
  tags: ["Admin - League Series"],
  summary: "List league series (admin, paginated)",
  request: { query: adminLeagueSeriesListQuerySchema },
  responses: {
    "200": {
      description: "League series fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(seriesListDataSchema, {
            messageExample: messages.success.leagueSeries.list,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-series.view",
      content: { "application/json": { schema: forbiddenError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-series/{seriesId}",
  tags: ["Admin - League Series"],
  summary: "Get a league series (admin)",
  request: { params: seriesIdParamSchema },
  responses: {
    "200": {
      description: "League series found",
      content: {
        "application/json": {
          schema: successResponseSchema(adminSeriesSchema, {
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

registry.registerPath({
  method: "post",
  path: "/admin/league-series",
  tags: ["Admin - League Series"],
  summary: "Create a league series (admin)",
  request: {
    body: { content: { "application/json": { schema: createLeagueSeriesSchema } } },
  },
  responses: {
    "201": {
      description: "League series created",
      content: {
        "application/json": {
          schema: successResponseSchema(adminSeriesSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueSeries.created,
          }),
        },
      },
    },
    "404": {
      description: "Age category not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.ageCategory.notFound),
        },
      },
    },
    "409": {
      description: "Duplicate name within the age category",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-series/{seriesId}",
  tags: ["Admin - League Series"],
  summary: "Update a league series name (admin)",
  description: "The age category of a series is immutable.",
  request: {
    params: seriesIdParamSchema,
    body: { content: { "application/json": { schema: updateLeagueSeriesSchema } } },
  },
  responses: {
    "200": {
      description: "League series updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminSeriesSchema, {
            messageExample: messages.success.leagueSeries.updated,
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
    "409": {
      description: "Duplicate name within the age category",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-series/{seriesId}",
  tags: ["Admin - League Series"],
  summary: "Delete a league series (admin)",
  description: "A series can only be deleted while it has zero editions.",
  request: { params: seriesIdParamSchema },
  responses: {
    "200": {
      description: "League series deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.leagueSeries.deleted,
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
    "409": {
      description: "Series has editions",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            409,
            messages.error.leagueSeries.hasEditions,
          ),
        },
      },
    },
  },
});
