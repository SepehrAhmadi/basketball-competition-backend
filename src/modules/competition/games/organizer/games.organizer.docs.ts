import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { publicGameSchema } from "../games.docs.ts";
import { editionSummarySchema } from "../../../../swagger/edition-summary.docs.ts";
import {
  adminGamesListQuerySchema,
  createGameSchema,
  editionIdParamSchema,
  enterGameResultSchema,
  gameIdParamSchema,
  updateGameScheduleSchema,
  updateGameStatusSchema,
} from "../admin/games.admin.validation.ts";

const lockField = z.union([advisorySchema, z.null()]);
const organizerGameSchema = publicGameSchema.extend({
  resultNote: z.string().nullable(),
  cancelReason: z.string().nullable(),
  scheduleLock: lockField,
  startLock: lockField,
  cancelLock: lockField,
  resultLock: lockField,
  deleteLock: lockField,
  issues: z.array(advisorySchema),
});

const organizerGamesListSchema = z.object({
  edition: editionSummarySchema,
  lock: lockField,
  items: z.array(organizerGameSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  summary: z.object({
    byStatus: z.object({
      SCHEDULED: z.number(),
      LIVE: z.number(),
      FINISHED: z.number(),
      CANCELED: z.number(),
    }),
    resultPending: z.number(),
    unfinished: z.number(),
    issues: z.array(advisorySchema),
  }),
});

const TAG = "Organizer - Games";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, messages.error.game.notFound);
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/games",
  tags: [TAG],
  summary: "List games of an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    query: adminGamesListQuerySchema,
  },
  responses: {
    "200": {
      description: "Games fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGamesListSchema, {
            messageExample: messages.success.game.list,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.view", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/games/{gameId}",
  tags: [TAG],
  summary: "Get a game of an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Game fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            messageExample: messages.success.game.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.view", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-editions/{editionId}/games",
  tags: [TAG],
  summary: "Create a group-stage or bracket game in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: createGameSchema } } },
  },
  responses: {
    "201": {
      description: "Game created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            statusCode: 201,
            messageExample: messages.success.game.created,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.create", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition, team, series, or reschedule source not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}/games/{gameId}",
  tags: [TAG],
  summary: "Update game schedule in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: updateGameScheduleSchema } } },
  },
  responses: {
    "200": {
      description: "Schedule updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            messageExample: messages.success.game.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.update", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/league-editions/{editionId}/games/{gameId}/status",
  tags: [TAG],
  summary: "Change game status (LIVE or CANCELED) in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: updateGameStatusSchema } } },
  },
  responses: {
    "200": {
      description: "Status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            messageExample: messages.success.game.statusUpdated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.update", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}/games/{gameId}/result",
  tags: [TAG],
  summary: "Enter or edit game result in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: enterGameResultSchema } } },
  },
  responses: {
    "200": {
      description: "Result saved",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            messageExample: messages.success.game.resultSaved,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.result", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/games/{gameId}/result",
  tags: [TAG],
  summary: "Clear a game result in an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Result cleared",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerGameSchema, {
            messageExample: messages.success.game.resultCleared,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.result", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/games/{gameId}",
  tags: [TAG],
  summary: "Delete a game in an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Game deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.object({ id: z.number() }), {
            messageExample: messages.success.game.deleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.delete", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or game not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});
