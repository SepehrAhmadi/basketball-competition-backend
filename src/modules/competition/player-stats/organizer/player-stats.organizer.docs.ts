import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { editionSummarySchema } from "../../../../swagger/edition-summary.docs.ts";
import {
  boxScoreRowSchema,
  quarterScoreSchema,
  scoresheetPublicGameSchema,
  teamStatTotalsSchema,
} from "../player-stats.docs.ts";
import {
  eventIdParamSchema,
  finishScoresheetSchema,
  gameIdParamSchema,
  recordEventSchema,
  saveManualStatsSchema,
  updateLineupSchema,
  updatePeriodSchema,
} from "../admin/player-stats.admin.validation.ts";

const lockField = z.union([advisorySchema, z.null()]);
const organizerScoresheetSchema = z.object({
  edition: editionSummarySchema,
  game: scoresheetPublicGameSchema.extend({
    resultNote: z.string().nullable(),
    cancelReason: z.string().nullable(),
    scheduleLock: lockField,
    startLock: lockField,
    cancelLock: lockField,
    resultLock: lockField,
    deleteLock: lockField,
    issues: z.array(advisorySchema),
  }),
  quarterScores: z.array(quarterScoreSchema),
  onCourt: z.object({
    home: z.array(boxScoreRowSchema),
    away: z.array(boxScoreRowSchema),
  }),
  teamStats: z.object({
    home: teamStatTotalsSchema,
    away: teamStatTotalsSchema,
  }),
  boxScore: z.object({
    home: z.array(boxScoreRowSchema),
    away: z.array(boxScoreRowSchema),
  }),
  rosters: z.object({
    home: z.array(boxScoreRowSchema),
    away: z.array(boxScoreRowSchema),
  }),
  recentEvents: z.array(z.any()),
  hasLiveEvents: z.boolean(),
  liveLock: lockField,
  statsLock: lockField,
  issues: z.array(advisorySchema),
});

const TAG = "Organizer - Scoresheet";
const basePath = "/organizer/league-editions/{editionId}/games/{gameId}/scoresheet";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, messages.error.game.notFound);
const conflict = errorResponseSchema(409, messages.error.scoresheet.notLive);

registry.registerPath({
  method: "get",
  path: basePath,
  tags: [TAG],
  summary: "Get live game scoresheet and rosters for an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Scoresheet fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.found,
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
  method: "put",
  path: `${basePath}/lineup`,
  tags: [TAG],
  summary: "Set starters or substitute a player (live)",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { required: true, content: { "application/json": { schema: updateLineupSchema } } },
  },
  responses: {
    "200": {
      description: "Lineup updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.lineupUpdated,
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
  method: "patch",
  path: `${basePath}/period`,
  tags: [TAG],
  summary: "Change current quarter / OT period (live)",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { required: true, content: { "application/json": { schema: updatePeriodSchema } } },
  },
  responses: {
    "200": {
      description: "Period updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.periodUpdated,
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
  method: "post",
  path: `${basePath}/events`,
  tags: [TAG],
  summary: "Record a live stat event",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { required: true, content: { "application/json": { schema: recordEventSchema } } },
  },
  responses: {
    "201": {
      description: "Event recorded",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            statusCode: 201,
            messageExample: messages.success.scoresheet.eventRecorded,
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
  path: `${basePath}/events/{eventId}`,
  tags: [TAG],
  summary: "Undo a live stat event",
  request: { headers: organizerIdHeaderSchema, params: eventIdParamSchema },
  responses: {
    "200": {
      description: "Event deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.eventDeleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: games.result", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition, game, or event not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: `${basePath}/finish`,
  tags: [TAG],
  summary: "Finish a LIVE game from the scoresheet",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { required: false, content: { "application/json": { schema: finishScoresheetSchema } } },
  },
  responses: {
    "200": {
      description: "Game finished",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.finished,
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
  method: "put",
  path: `${basePath}/stats`,
  tags: [TAG],
  summary: "Save or edit post-game box-score stats",
  request: {
    headers: organizerIdHeaderSchema,
    params: gameIdParamSchema,
    body: { required: true, content: { "application/json": { schema: saveManualStatsSchema } } },
  },
  responses: {
    "200": {
      description: "Player stats saved",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerScoresheetSchema, {
            messageExample: messages.success.scoresheet.statsSaved,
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
