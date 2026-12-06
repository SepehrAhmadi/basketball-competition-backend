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
} from "./league-series.admin.validation.ts";
import { seriesIdParamSchema } from "../league-series.validation.ts";
import { updateLeagueSeriesStatusSchema } from "./league-series.admin.validation.ts";

const seriesLogoField = z.string().openapi({
  description: "League series logo image (JPEG/PNG/WEBP, max 2MB)",
  type: "string",
  format: "binary",
});

const removeLogoDocField = z
  .boolean()
  .optional()
  .openapi({
    example: false,
    description:
      'Send "true" (multipart text field) to remove the existing logo when no new logo file is provided. A newly uploaded logo takes precedence over removeLogo.',
  });

const createSeriesRequestSchema = z
  .object({
    name: z.string().openapi({ example: "ستارگان" }),
    ageCategoryId: z.number().openapi({ example: 3 }),
    logo: seriesLogoField.optional(),
    removeLogo: removeLogoDocField,
  })
  .openapi("CreateLeagueSeriesRequest");

const updateSeriesRequestSchema = z
  .object({
    name: z.string().optional().openapi({ example: "ستارگان" }),
    logo: seriesLogoField.optional(),
    removeLogo: removeLogoDocField,
  })
  .openapi("UpdateLeagueSeriesRequest");

const adminSeriesSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "ستارگان" }),
    logoUrl: z
      .string()
      .nullable()
      .openapi({
        example: "/uploads/league-series/series-1.png",
        description: "Absolute public URL built from BASE_URL",
      }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 3 }),
      name: z.string().openapi({ example: "نوجوانان" }),
    }),
    editionsCount: z.number().openapi({ example: 2 }),
    status: z.enum(["ACTIVE", "INACTIVE"]),
    deleteLock: z.union([advisorySchema, z.null()]),
    statusLock: z.union([advisorySchema, z.null()]),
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
  description:
    "Accepts multipart/form-data with series fields plus an optional logo image file field named `logo` and an optional `removeLogo` text field (\"true\"/\"false\"). If no logo is sent, logoUrl stays null.",
  request: {
    body: { content: { "multipart/form-data": { schema: createSeriesRequestSchema } } },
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
  summary: "Update a league series (admin)",
  description:
    "The age category of a series is immutable; sending ageCategoryId returns 400. Accepts multipart/form-data with series fields plus an optional logo image file field named `logo` and an optional `removeLogo` text field (\"true\"/\"false\"). If no logo is sent and removeLogo is not \"true\", the existing logo remains unchanged. Send removeLogo=\"true\" with no logo file to delete the existing logo (logoUrl becomes null). A newly uploaded logo takes precedence over removeLogo.",
  request: {
    params: seriesIdParamSchema,
    body: { content: { "multipart/form-data": { schema: updateSeriesRequestSchema } } },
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
  method: "patch",
  path: "/admin/league-series/{seriesId}/status",
  tags: ["Admin - League Series"],
  summary: "Activate or deactivate a league series",
  request: {
    params: seriesIdParamSchema,
    body: { content: { "application/json": { schema: updateLeagueSeriesStatusSchema } } },
  },
  responses: {
    "200": {
      description: "League series status updated",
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
      content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueSeries.notFound) } },
    },
    "409": {
      description: "Series has open editions",
      content: { "application/json": { schema: errorResponseSchema(409, messages.error.leagueSeries.hasOpenEdition) } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-series/{seriesId}",
  tags: ["Admin - League Series"],
  summary: "Delete a league series (admin)",
  description: "Allowed only while the series has zero editions (any status).",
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
