import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { seriesIdParamSchema } from "../league-series.validation.ts";
import {
  adminLeagueSeriesListQuerySchema,
  updateLeagueSeriesStatusSchema,
} from "../admin/league-series.admin.validation.ts";

const seriesLogoField = z.string().openapi({
  description: "League series logo image (JPEG/PNG/WEBP, max 2MB)",
  type: "string",
  format: "binary",
});

const createOrganizerSeriesRequestSchema = z.object({
  name: z.string().openapi({ example: "ستارگان" }),
  ageCategoryId: z.number().openapi({ example: 3 }),
  logo: seriesLogoField.optional(),
});

const updateOrganizerSeriesRequestSchema = z.object({
  name: z.string().openapi({ example: "ستارگان" }),
  logo: seriesLogoField.optional(),
  removeLogo: z.boolean().optional(),
});

const organizerSeriesSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "ستارگان" }),
    logoUrl: z.string().nullable(),
    ageCategory: z.object({
      id: z.number().openapi({ example: 3 }),
      name: z.string().openapi({ example: "نوجوانان" }),
    }),
    editionsCount: z.number().openapi({ example: 2 }),
    status: z.enum(["ACTIVE", "INACTIVE"]),
    deleteLock: z.union([advisorySchema, z.null()]),
    statusLock: z.union([advisorySchema, z.null()]),
    createdAt: z.date(),
    updatedAt: z.date(),
  })
  .openapi("OrganizerLeagueSeries");

const TAG = "Organizer - League Series";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.leagueSeries.notFound);
const conflictError = errorResponseSchema(409, messages.error.leagueSeries.nameExists);

registry.registerPath({
  method: "get",
  path: "/organizer/league-series",
  tags: [TAG],
  summary: "List league series owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueSeriesListQuerySchema },
  responses: {
    "200": {
      description: "League series fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerSeriesSchema),
            { messageExample: messages.success.leagueSeries.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.view", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-series/{seriesId}",
  tags: [TAG],
  summary: "Get a league series owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: seriesIdParamSchema },
  responses: {
    "200": {
      description: "League series found",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeriesSchema, {
            messageExample: messages.success.leagueSeries.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League series not found", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-series",
  tags: [TAG],
  summary: "Create a league series in the active organizer workspace",
  request: {
    headers: organizerIdHeaderSchema,
    body: {
      content: { "multipart/form-data": { schema: createOrganizerSeriesRequestSchema } },
    },
  },
  responses: {
    "201": {
      description: "League series created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeriesSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueSeries.created,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Age category not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.ageCategory.notFound) } } },
    "409": { description: "Duplicate name within this organizer and age category", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-series/{seriesId}",
  tags: [TAG],
  summary: "Update a league series owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: seriesIdParamSchema,
    body: {
      content: { "multipart/form-data": { schema: updateOrganizerSeriesRequestSchema } },
    },
  },
  responses: {
    "200": {
      description: "League series updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeriesSchema, {
            messageExample: messages.success.leagueSeries.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League series not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Duplicate name within this organizer and age category", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/league-series/{seriesId}/status",
  tags: [TAG],
  summary: "Activate or deactivate a league series owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: seriesIdParamSchema,
    body: { content: { "application/json": { schema: updateLeagueSeriesStatusSchema } } },
  },
  responses: {
    "200": {
      description: "League series status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeriesSchema, {
            messageExample: messages.success.leagueSeries.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League series not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Series has open editions", content: { "application/json": { schema: errorResponseSchema(409, messages.error.leagueSeries.hasOpenEdition) } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-series/{seriesId}",
  tags: [TAG],
  summary: "Delete a league series owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: seriesIdParamSchema },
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
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-series.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League series not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Series has editions", content: { "application/json": { schema: errorResponseSchema(409, messages.error.leagueSeries.hasEditions) } } },
  },
});
