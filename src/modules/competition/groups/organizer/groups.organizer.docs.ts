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
import { standingRowSchema } from "../../standings/standings.docs.ts";
import { editionSummarySchema } from "../../../../swagger/edition-summary.docs.ts";
import {
  createGroupSchema,
  editionIdParamSchema,
  groupParamSchema,
  groupTeamParamSchema,
  unassignedTeamsQuerySchema,
  updateGroupSchema,
} from "../admin/groups.admin.validation.ts";

const groupTeamSchema = z.object({
  leagueTeamId: z.number(),
  team: z.object({ id: z.number(), name: z.string(), logoUrl: z.string().nullable() }),
  organization: z.object({ id: z.number(), name: z.string() }).nullable(),
  teamStatus: z.enum(["ACTIVE", "INACTIVE", "DELETED"]).optional(),
});

const groupItemSchema = z.object({
  id: z.number(),
  name: z.string(),
  qualifiersOverride: z.number().nullable(),
  qualifiers: z.number().nullable(),
  teamsCount: z.number(),
  gamesCount: z.number(),
  finishedGamesCount: z.number(),
  issues: z.array(advisorySchema),
  lock: z.union([advisorySchema, z.null()]),
  qualifiersLock: z.union([advisorySchema, z.null()]),
  teams: z.array(groupTeamSchema),
  standings: z.array(standingRowSchema),
});

const groupSummarySchema = z.object({
  id: z.number(),
  teamsCount: z.number(),
  qualifiers: z.number().nullable(),
  issues: z.array(advisorySchema),
});

const groupsListSchema = z.object({
  edition: editionSummarySchema,
  lock: z.union([advisorySchema, z.null()]),
  groups: z.array(groupItemSchema),
  unassignedCount: z.number(),
  issues: z.array(advisorySchema),
});

const placementSchema = z.object({
  affectedGroups: z.array(groupSummarySchema),
  unassignedCount: z.number(),
  issues: z.array(advisorySchema),
});

const TAG = "Organizer - League Groups";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.group.notFound);
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/groups",
  tags: [TAG],
  summary: "List groups of an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Groups fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(groupsListSchema, {
            messageExample: messages.success.group.list,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/groups/unassigned-teams",
  tags: [TAG],
  summary: "List unassigned teams of an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    query: unassignedTeamsQuerySchema,
  },
  responses: {
    "200": {
      description: "Unassigned teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(groupTeamSchema),
            { messageExample: messages.success.group.unassignedList },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-editions/{editionId}/groups",
  tags: [TAG],
  summary: "Create a group in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: createGroupSchema } } },
  },
  responses: {
    "201": {
      description: "Group created",
      content: {
        "application/json": {
          schema: successResponseSchema(groupItemSchema, {
            statusCode: 201,
            messageExample: messages.success.group.created,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}/groups/{groupId}",
  tags: [TAG],
  summary: "Update a group in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: groupParamSchema,
    body: { content: { "application/json": { schema: updateGroupSchema } } },
  },
  responses: {
    "200": {
      description: "Group updated",
      content: {
        "application/json": {
          schema: successResponseSchema(groupItemSchema, {
            messageExample: messages.success.group.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition or group not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/groups/{groupId}",
  tags: [TAG],
  summary: "Delete a group in an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: groupParamSchema },
  responses: {
    "200": {
      description: "Group deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ unassignedCount: z.number(), issues: z.array(advisorySchema) }),
            { messageExample: messages.success.group.deleted },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition or group not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}/groups/{groupId}/teams/{leagueTeamId}",
  tags: [TAG],
  summary: "Assign or move a team to a group in an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: groupTeamParamSchema },
  responses: {
    "200": {
      description: "Team assigned",
      content: {
        "application/json": {
          schema: successResponseSchema(placementSchema, {
            messageExample: messages.success.group.teamAssigned,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition, group, or league team not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/groups/{groupId}/teams/{leagueTeamId}",
  tags: [TAG],
  summary: "Remove a team from a group in an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: groupTeamParamSchema },
  responses: {
    "200": {
      description: "Team removed from group",
      content: {
        "application/json": {
          schema: successResponseSchema(placementSchema, {
            messageExample: messages.success.group.teamRemoved,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: groups.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Edition, group, or team membership not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});
