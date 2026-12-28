import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { advisorySchema } from "../../../swagger/advisory.docs.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../shared/schemas.validation.ts";
import {
  createSeasonSchema,
  updateSeasonSchema,
  seasonListQuerySchema,
  seasonIdParamSchema,
} from "../seasons.validation.ts";

const organizerSeasonSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    organizerId: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "فصل اول" }),
    startDate: z.string().nullable().openapi({ example: "1405/06/01" }),
    endDate: z.string().nullable().openapi({ example: "1406/03/01" }),
    isActive: z.boolean().openapi({ example: true }),
    inUse: z.boolean().optional(),
    deleteLock: z.union([advisorySchema, z.null()]).optional(),
    statusLock: z.union([advisorySchema, z.null()]).optional(),
    createdAt: z.date(),
  })
  .openapi("OrganizerSeason");

const TAG = "Organizer - Seasons";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.season.notFound);

registry.registerPath({
  method: "get",
  path: "/organizer/seasons",
  tags: [TAG],
  summary: "List seasons owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    query: seasonListQuerySchema,
  },
  responses: {
    "200": {
      description: "Organizer seasons fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerSeasonSchema),
            { messageExample: messages.success.season.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: seasons.view", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/seasons/{seasonId}",
  tags: [TAG],
  summary: "Get a season owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: seasonIdParamSchema,
  },
  responses: {
    "200": {
      description: "Season found",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeasonSchema, {
            messageExample: messages.success.season.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: seasons.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Season not found", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/seasons",
  tags: [TAG],
  summary: "Create a season in the active organizer workspace",
  request: {
    headers: organizerIdHeaderSchema,
    body: { content: { "application/json": { schema: createSeasonSchema } } },
  },
  responses: {
    "201": {
      description: "Season created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeasonSchema, {
            statusCode: 201,
            messageExample: messages.success.season.created,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: seasons.create", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/seasons/{seasonId}",
  tags: [TAG],
  summary: "Update a season owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: seasonIdParamSchema,
    body: { content: { "application/json": { schema: updateSeasonSchema } } },
  },
  responses: {
    "200": {
      description: "Season updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerSeasonSchema, {
            messageExample: messages.success.season.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: seasons.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Season not found", content: { "application/json": { schema: notFoundError } } },
    "409": {
      description: "Season in use cannot be deactivated",
      content: { "application/json": { schema: errorResponseSchema(409, messages.error.season.inUse) } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/seasons/{seasonId}",
  tags: [TAG],
  summary: "Delete a season owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: seasonIdParamSchema,
  },
  responses: {
    "200": {
      description: "Season deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.season.deleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: seasons.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Season not found", content: { "application/json": { schema: notFoundError } } },
    "409": {
      description: "Season is in use or has dependents",
      content: { "application/json": { schema: errorResponseSchema(409, messages.error.season.inUse) } },
    },
  },
});
