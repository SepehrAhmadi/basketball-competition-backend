import { z } from "zod";
import { messages } from "../../../../../language/message.ts";
import { registry } from "../../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../../swagger/helpers.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../../swagger/advisory.docs.ts";
import {
  editionIdParamSchema,
  adminLeagueEditionListQuerySchema,
  createLeagueEditionSchema,
  updateLeagueEditionSchema,
  updateLeagueEditionStatusSchema,
} from "../../admin/edition/league-editions.admin.validation.ts";
import { leagueEditionSchema as baseLeagueSchema } from "../../league-editions.docs.ts";

const editionLockSchema = z.union([advisorySchema, z.null()]);
const organizerLeagueEditionSchema = baseLeagueSchema
  .omit({ can: true, registerLock: true })
  .extend({
    pendingRequestsCount: z.number().int(),
    pendingInvitesCount: z.number().int(),
    deleteLock: editionLockSchema,
    registrationModeLock: editionLockSchema,
    statusOptions: z.array(
      z.object({
        status: z.enum(["INACTIVE", "REGISTRATION", "ACTIVE", "FINISHED"]),
        lock: editionLockSchema,
      }),
    ),
  })
  .openapi("OrganizerLeagueEdition");

const TAG = "Organizer - League Editions";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.leagueEdition.notFound);
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions",
  tags: [TAG],
  summary: "List league editions owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueEditionListQuerySchema },
  responses: {
    "200": {
      description: "League editions fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerLeagueEditionSchema),
            { messageExample: messages.success.leagueEdition.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.view", content: { "application/json": { schema: forbiddenError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}",
  tags: [TAG],
  summary: "Get a league edition owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League edition found",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueEditionSchema, {
            messageExample: messages.success.leagueEdition.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-editions",
  tags: [TAG],
  summary: "Create a league edition inside the active organizer workspace",
  request: {
    headers: organizerIdHeaderSchema,
    body: { content: { "application/json": { schema: createLeagueEditionSchema } } },
  },
  responses: {
    "201": {
      description: "League edition created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueEditionSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueEdition.created,
          }),
        },
      },
    },
    "400": { description: "Validation error or cutoff missing", content: { "application/json": { schema: errorResponseSchema(400, messages.error.leagueEdition.cutoffMissing) } } },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League series or season not found in this organizer", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueSeries.notFound) } } },
    "409": { description: "Edition already exists", content: { "application/json": { schema: errorResponseSchema(409, messages.error.leagueEdition.alreadyExists) } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}",
  tags: [TAG],
  summary: "Update a league edition owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: updateLeagueEditionSchema } } },
  },
  responses: {
    "200": {
      description: "League edition updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueEditionSchema, {
            messageExample: messages.success.leagueEdition.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/league-editions/{editionId}/status",
  tags: [TAG],
  summary: "Change league edition status",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: updateLeagueEditionStatusSchema } } },
  },
  responses: {
    "200": {
      description: "League edition status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueEditionSchema, {
            messageExample: messages.success.leagueEdition.statusUpdated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Status transition conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}",
  tags: [TAG],
  summary: "Delete a league edition owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League edition deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.leagueEdition.deleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Edition has dependents", content: { "application/json": { schema: conflictError } } },
  },
});
