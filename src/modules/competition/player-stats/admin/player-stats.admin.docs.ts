import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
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
} from "./player-stats.admin.validation.ts";

const lockField = (description: string) =>
  z.union([advisorySchema, z.null()]).openapi({ example: null, description });

const scoresheetAdminGameSchema = scoresheetPublicGameSchema.extend({
  resultNote: z.string().nullable().openapi({ example: null }),
  cancelReason: z.string().nullable().openapi({ example: null }),
  scheduleLock: lockField("Null when schedule is editable."),
  startLock: lockField("Null when game can start."),
  cancelLock: lockField("Null when game can be canceled."),
  resultLock: lockField("Null when result can be entered/cleared."),
  deleteLock: lockField("Null when game can be deleted."),
  issues: z.array(advisorySchema),
});

const gameEventItemSchema = z
  .object({
    id: z.number().openapi({ example: 15 }),
    period: z.number().openapi({ example: 3 }),
    periodLabel: z.string().openapi({ example: "Q3" }),
    leagueTeamId: z.number().openapi({ example: 11 }),
    leagueTeamMemberId: z.number().openapi({ example: 21 }),
    jerseyNumber: z.number().nullable().openapi({ example: 7 }),
    playerName: z.string().openapi({ example: "علی رضایی" }),
    eventType: z.string().openapi({ example: "THREE_PT_MADE" }),
    pointsDelta: z.number().openapi({ example: 3 }),
    createdAt: z.string().openapi({ example: "2026-12-12T08:00:00.000Z" }),
  })
  .openapi("GameEventItem");

const adminScoresheetSchema = z
  .object({
    edition: editionSummarySchema,
    game: scoresheetAdminGameSchema,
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
    recentEvents: z.array(gameEventItemSchema),
    hasLiveEvents: z.boolean().openapi({ example: true }),
    liveLock: lockField(
      "Null when live scoresheet mutations are allowed. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `NOT_LIVE`, `BRACKET_EXISTS`, `DEPENDENT_STARTED`.",
    ),
    statsLock: lockField(
      "Null when post-game manual box-score edits are allowed. Codes: " +
        "`FINISHED`, `STATS_ONLY_FOR_FINISHED`, `FORFEIT_GAME`.",
    ),
    issues: z.array(advisorySchema).openapi({
      description:
        "Warnings such as `STATS_SCORE_MISMATCH` and `LINEUP_INCOMPLETE`.",
    }),
  })
  .openapi("AdminScoresheet");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");

function jsonError(status: number, message: string) {
  return {
    "application/json": { schema: errorResponseSchema(status, message) },
  };
}

function scoresheetErrors(permission: string, hasBadRequest = false) {
  return {
    ...(hasBadRequest
      ? {
          "400": {
            description: "Validation or score error",
            content: jsonError(400, messages.error.game.tieNotAllowed),
          },
        }
      : {}),
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: `Missing permission: ${permission}`,
      content: jsonError(403, "Forbidden"),
    },
    "404": {
      description: "League, game, or event not found",
      content: jsonError(404, messages.error.game.notFound),
    },
    "409": {
      description: "Lock or roster conflict",
      content: jsonError(409, messages.error.scoresheet.notLive),
    },
  };
}

const basePath = "/admin/league-editions/{editionId}/games/{gameId}/scoresheet";

registry.registerPath({
  method: "get",
  path: basePath,
  tags: ["Admin - Scoresheet"],
  summary: "Get game scoresheet and rosters (admin)",
  request: { params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Admin scoresheet fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.found,
          }),
        },
      },
    },
    ...scoresheetErrors("games.view"),
  },
});

registry.registerPath({
  method: "put",
  path: `${basePath}/lineup`,
  tags: ["Admin - Scoresheet"],
  summary: "Set starters or substitute a player (live)",
  request: {
    params: gameIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: updateLineupSchema } },
    },
  },
  responses: {
    "200": {
      description: "Lineup updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.lineupUpdated,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result", true),
  },
});

registry.registerPath({
  method: "patch",
  path: `${basePath}/period`,
  tags: ["Admin - Scoresheet"],
  summary: "Change current quarter / OT period (live)",
  request: {
    params: gameIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: updatePeriodSchema } },
    },
  },
  responses: {
    "200": {
      description: "Period updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.periodUpdated,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result", true),
  },
});

registry.registerPath({
  method: "post",
  path: `${basePath}/events`,
  tags: ["Admin - Scoresheet"],
  summary: "Record a live stat event",
  request: {
    params: gameIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: recordEventSchema } },
    },
  },
  responses: {
    "201": {
      description: "Event recorded",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.eventRecorded,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result", true),
  },
});

registry.registerPath({
  method: "delete",
  path: `${basePath}/events/{eventId}`,
  tags: ["Admin - Scoresheet"],
  summary: "Delete / undo a live stat event",
  request: { params: eventIdParamSchema },
  responses: {
    "200": {
      description: "Event deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.eventDeleted,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result"),
  },
});

registry.registerPath({
  method: "post",
  path: `${basePath}/finish`,
  tags: ["Admin - Scoresheet"],
  summary: "Finish a LIVE game from the scoresheet",
  request: {
    params: gameIdParamSchema,
    body: {
      required: false,
      content: { "application/json": { schema: finishScoresheetSchema } },
    },
  },
  responses: {
    "200": {
      description: "Game finished",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.finished,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result", true),
  },
});

registry.registerPath({
  method: "put",
  path: `${basePath}/stats`,
  tags: ["Admin - Scoresheet"],
  summary: "Save or edit post-game player box-score stats",
  request: {
    params: gameIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: saveManualStatsSchema } },
    },
  },
  responses: {
    "200": {
      description: "Player stats saved",
      content: {
        "application/json": {
          schema: successResponseSchema(adminScoresheetSchema, {
            messageExample: messages.success.scoresheet.statsSaved,
          }),
        },
      },
    },
    ...scoresheetErrors("games.result", true),
  },
});
