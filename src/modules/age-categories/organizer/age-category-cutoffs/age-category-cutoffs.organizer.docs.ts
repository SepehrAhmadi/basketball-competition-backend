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
import {
  cutoffIdParamSchema,
  createCutoffSchema,
  updateCutoffSchema,
  cutoffListQuerySchema,
} from "../../admin/age-category-cutoffs/age-category-cutoffs.admin.validation.ts";
import { ageCategoryCutoffSchema } from "../../admin/age-category-cutoffs/age-category-cutoffs.admin.docs.ts";

const TAG = "Organizer - Age Category Cutoffs";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad Request");

registry.registerPath({
  method: "get",
  path: "/organizer/age-category-cutoffs",
  tags: [TAG],
  summary: "List age category cutoffs scoped to the active organizer's seasons",
  request: { headers: organizerIdHeaderSchema, query: cutoffListQuerySchema },
  responses: {
    "200": {
      description: "Paginated list of cutoffs",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(ageCategoryCutoffSchema),
            { messageExample: messages.success.ageCategoryCutoff.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: age-category-cutoffs.view or leagues.view", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/age-category-cutoffs/{cutoffId}",
  tags: [TAG],
  summary: "Get an age category cutoff owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: cutoffIdParamSchema },
  responses: {
    "200": {
      description: "Cutoff found",
      content: {
        "application/json": {
          schema: successResponseSchema(ageCategoryCutoffSchema, {
            messageExample: messages.success.ageCategoryCutoff.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: age-category-cutoffs.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Cutoff not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.ageCategoryCutoff.notFound) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/age-category-cutoffs",
  tags: [TAG],
  summary: "Create an age category cutoff for a season owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    body: { content: { "application/json": { schema: createCutoffSchema } } },
  },
  responses: {
    "201": {
      description: "Cutoff created",
      content: {
        "application/json": {
          schema: successResponseSchema(ageCategoryCutoffSchema, {
            statusCode: 201,
            messageExample: messages.success.ageCategoryCutoff.created,
          }),
        },
      },
    },
    "400": { description: "Validation error", content: { "application/json": { schema: badRequestError } } },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: age-category-cutoffs.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Age category or season not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.season.notFound) } } },
    "409": { description: "Cutoff already exists for this category and season", content: { "application/json": { schema: errorResponseSchema(409, messages.error.ageCategoryCutoff.alreadyExists) } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/age-category-cutoffs/{cutoffId}",
  tags: [TAG],
  summary: "Update an age category cutoff owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: cutoffIdParamSchema,
    body: { content: { "application/json": { schema: updateCutoffSchema } } },
  },
  responses: {
    "200": {
      description: "Cutoff updated",
      content: {
        "application/json": {
          schema: successResponseSchema(ageCategoryCutoffSchema, {
            messageExample: messages.success.ageCategoryCutoff.updated,
          }),
        },
      },
    },
    "400": { description: "Validation error", content: { "application/json": { schema: badRequestError } } },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: age-category-cutoffs.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Cutoff or target season not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.season.notFound) } } },
    "409": { description: "Duplicate season for category, or cutoff in use", content: { "application/json": { schema: errorResponseSchema(409, messages.error.ageCategoryCutoff.inUse) } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/age-category-cutoffs/{cutoffId}",
  tags: [TAG],
  summary: "Delete an age category cutoff owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: cutoffIdParamSchema },
  responses: {
    "200": {
      description: "Cutoff deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.ageCategoryCutoff.deleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: age-category-cutoffs.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Cutoff not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.ageCategoryCutoff.notFound) } } },
    "409": { description: "Cutoff has dependents", content: { "application/json": { schema: errorResponseSchema(409, messages.error.ageCategoryCutoff.inUse) } } },
  },
});
