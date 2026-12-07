import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { publicGameSchema } from "../games.docs.ts";
import { editionSummarySchema } from "../../../../swagger/edition-summary.docs.ts";
import {
  adminGamesListQuerySchema,
  createGameSchema,
  enterGameResultSchema,
  gameIdParamSchema,
  editionIdParamSchema,
  updateGameScheduleSchema,
  updateGameStatusSchema,
} from "./games.admin.validation.ts";

const lockField = (description: string) =>
  z.union([advisorySchema, z.null()]).openapi({ example: null, description });

const adminGameSchema = publicGameSchema
  .extend({
    resultNote: z.string().nullable().openapi({ example: null }),
    cancelReason: z.string().nullable().openapi({ example: null }),
    scheduleLock: lockField(
      "Null when the schedule can be edited. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `BRACKET_EXISTS`, " +
        "`DEPENDENT_STARTED`.",
    ),
    startLock: lockField(
      "Null when the game can be started (status LIVE). Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `BRACKET_EXISTS`, " +
        "`DEPENDENT_STARTED`.",
    ),
    cancelLock: lockField(
      "Null when the game can be canceled. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `BRACKET_EXISTS`, " +
        "`DEPENDENT_STARTED`.",
    ),
    resultLock: lockField(
      "Null when a result can be entered, edited or cleared. Codes: " +
        "`FINISHED`, `LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `BRACKET_EXISTS`, " +
        "`DEPENDENT_STARTED`. Show \"clear result\" when `status = FINISHED` " +
        "and `resultLock = null`.",
    ),
    deleteLock: lockField(
      "Null when the game can be deleted. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `STATUS_LOCKED`, `HAS_REPLACEMENT`, " +
        "`BRACKET_EXISTS`, `DEPENDENT_STARTED`.",
    ),
    issues: z.array(advisorySchema).openapi({
      description:
        "Warnings for this game; `[]` when none. Codes: `RESULT_PENDING`, " +
        "`UNSCHEDULED` (produced only for `SCHEDULED` and `LIVE` games), " +
        "`HOME_AWAY_NOT_SWAPPED`, `OUTSIDE_LEAGUE_PERIOD`.",
    }),
  })
  .openapi("AdminGame");

const adminGamesListSchema = z
  .object({
    edition: editionSummarySchema,
    lock: z.union([advisorySchema, z.null()]).openapi({
      example: null,
      description:
        "Null when games can be created (\"new game\" button). Codes: " +
        "`FINISHED`, `LEAGUE_NOT_ACTIVE`, `FORMAT_NOT_SET`.",
    }),
    items: z.array(adminGameSchema),
    total: z.number().openapi({ example: 12 }),
    page: z.number().openapi({ example: 1 }),
    pageSize: z.number().openapi({ example: 20 }),
    summary: z
      .object({
        byStatus: z
          .object({
            SCHEDULED: z.number().openapi({ example: 8 }),
            LIVE: z.number().openapi({ example: 0 }),
            FINISHED: z.number().openapi({ example: 12 }),
            CANCELED: z.number().openapi({ example: 1 }),
          })
          .openapi({ description: "Always contains all four statuses." }),
        resultPending: z.number().openapi({
          example: 2,
          description: "Open games (SCHEDULED/LIVE) dated before today in Tehran.",
        }),
        unfinished: z.number().openapi({
          example: 8,
          description: "SCHEDULED + LIVE games.",
        }),
        issues: z.array(advisorySchema).openapi({
          description:
            "Code `UNFINISHED_GAMES` (WARNING) when `unfinished > 0`. " +
            "Informational; never blocks finishing the league.",
        }),
      })
      .openapi("AdminGamesSummary"),
  })
  .openapi("AdminGamesList");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");

function jsonError(status: number, message: string) {
  return {
    "application/json": { schema: errorResponseSchema(status, message) },
  };
}

type ErrorSpec = { description: string; message: string };

function gameErrors(options: {
  permission: string;
  notFound: ErrorSpec;
  badRequest?: ErrorSpec;
  conflict?: ErrorSpec;
}) {
  return {
    ...(options.badRequest
      ? {
          "400": {
            description: options.badRequest.description,
            content: jsonError(400, options.badRequest.message),
          },
        }
      : {}),
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: `Missing permission: ${options.permission}`,
      content: jsonError(403, "Forbidden"),
    },
    "404": {
      description: options.notFound.description,
      content: jsonError(404, options.notFound.message),
    },
    ...(options.conflict
      ? {
          "409": {
            description: options.conflict.description,
            content: jsonError(409, options.conflict.message),
          },
        }
      : {}),
  };
}

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/games",
  tags: ["Admin - Games"],
  summary: "List games of a league (admin)",
  description:
    "Filtered list ordered by date, time, id. Each item carries lock fields " +
    "and `issues`; `summary` covers the whole league. Supports `search` " +
    "(home or away team name) and `resultPending` (admin only: open games " +
    "dated before today in Tehran).",
  request: { params: editionIdParamSchema, query: adminGamesListQuerySchema },
  responses: {
    "200": {
      description: "Games fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGamesListSchema, {
            messageExample: messages.success.game.list,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.view",
      notFound: {
        description: "League not found",
        message: messages.error.leagueEdition.notFound,
      },
    }),
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/games/{gameId}",
  tags: ["Admin - Games"],
  summary: "Get a game (admin)",
  description: "Full detail with lock fields and `issues`.",
  request: { params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Game fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            messageExample: messages.success.game.found,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.view",
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
    }),
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/games",
  tags: ["Admin - Games"],
  summary: "Create a group-stage or bracket game",
  description:
    "When `bracketSeriesId` is omitted, creates a group-stage game (teams must " +
    "share a group, pair quota applies, blocked if a bracket exists). When " +
    "`bracketSeriesId` is provided, creates a game for that knockout series " +
    "up to its round's `bestOf` limit.",
  request: {
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: createGameSchema } } },
  },
  responses: {
    "201": {
      description: "Game created",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            statusCode: 201,
            messageExample: messages.success.game.created,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.create",
      badRequest: {
        description:
          "Validation error, same team, team without group, teams in different " +
          "groups, or teams do not match the bracket series",
        message: messages.error.game.sameTeam,
      },
      notFound: {
        description: "League, league team, bracket series, or reschedule source not found",
        message: messages.error.leagueTeam.notFound,
      },
      conflict: {
        description:
          "League finished or not active, format not set or not grouped, " +
          "bracket already exists for group stage, series not ready/decided/at " +
          "limit, pair limit reached, invalid reschedule source, or already rescheduled",
        message: messages.error.game.pairLimitReached,
      },
    }),
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}/games/{gameId}",
  tags: ["Admin - Games"],
  summary: "Update game schedule",
  description: "Date and time must be set or cleared together.",
  request: {
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: updateGameScheduleSchema } } },
  },
  responses: {
    "200": {
      description: "Schedule updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            messageExample: messages.success.game.updated,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.update",
      badRequest: {
        description: "Validation error",
        message: messages.error.game.dateTimeTogether,
      },
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
      conflict: {
        description: "League finished or not active, or schedule locked",
        message: messages.error.game.scheduleLocked,
      },
    }),
  },
});

registry.registerPath({
  method: "patch",
  path: "/admin/league-editions/{editionId}/games/{gameId}/status",
  tags: ["Admin - Games"],
  summary: "Change game status",
  description:
    "SCHEDULED to LIVE, SCHEDULED/LIVE to CANCELED. FINISHED games can " +
    "never be canceled and CANCELED games have no transitions. " +
    "`cancelReason` is accepted only together with `status: CANCELED`; " +
    "`cancelReason: null` is always valid.",
  request: {
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: updateGameStatusSchema } } },
  },
  responses: {
    "200": {
      description: "Status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            messageExample: messages.success.game.statusUpdated,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.update",
      badRequest: {
        description:
          "Validation error, or `cancelReason` sent with a status other than CANCELED",
        message: messages.error.game.cancelReasonNotAllowed,
      },
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
      conflict: {
        description: "League finished or not active, or status locked",
        message: messages.error.game.statusLocked,
      },
    }),
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}/games/{gameId}/result",
  tags: ["Admin - Games"],
  summary: "Enter or edit game result",
  description:
    "NORMAL with scores or FORFEIT with the forfeiting team; server writes 0/20.",
  request: {
    params: gameIdParamSchema,
    body: { content: { "application/json": { schema: enterGameResultSchema } } },
  },
  responses: {
    "200": {
      description: "Result saved",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            messageExample: messages.success.game.resultSaved,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.result",
      badRequest: {
        description:
          "Validation error, invalid score, tie not allowed, or forfeit team " +
          "is not one of the game's teams",
        message: messages.error.game.tieNotAllowed,
      },
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
      conflict: {
        description: "League finished or not active, or status locked",
        message: messages.error.game.statusLocked,
      },
    }),
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/games/{gameId}/result",
  tags: ["Admin - Games"],
  summary: "Clear a game result",
  description:
    "Undo for a wrongly entered result: returns a FINISHED game to " +
    "SCHEDULED and clears scores, result type, forfeit team and note.",
  request: { params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Result cleared",
      content: {
        "application/json": {
          schema: successResponseSchema(adminGameSchema, {
            messageExample: messages.success.game.resultCleared,
          }),
        },
      },
    },
    ...gameErrors({
      permission: "games.result",
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
      conflict: {
        description:
          "League finished or not active, no result to clear, or status locked",
        message: messages.error.game.noResultToClear,
      },
    }),
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/games/{gameId}",
  tags: ["Admin - Games"],
  summary: "Delete a game",
  description: "Only SCHEDULED or CANCELED games without a replacement.",
  request: { params: gameIdParamSchema },
  responses: {
    "200": {
      description: "Game deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ id: z.number().openapi({ example: 1 }) }),
            { messageExample: messages.success.game.deleted },
          ),
        },
      },
    },
    ...gameErrors({
      permission: "games.delete",
      notFound: {
        description: "League or game not found",
        message: messages.error.game.notFound,
      },
      conflict: {
        description:
          "League finished or not active, delete not allowed, or game has a replacement",
        message: messages.error.game.deleteNotAllowed,
      },
    }),
  },
});
