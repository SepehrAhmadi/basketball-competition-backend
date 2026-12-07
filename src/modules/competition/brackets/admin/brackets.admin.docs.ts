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
  bracketOrganizationSummarySchema,
  bracketSeedEntrySchema,
  bracketTeamSummarySchema,
  publicBracketSeriesSchema,
  publicBracketSlotSchema,
} from "../brackets.docs.ts";
import {
  createBracketSchema,
  editionIdParamSchema,
  roundNumberParamSchema,
  swapBracketSlotsSchema,
  updateBracketStatusSchema,
  updateRoundBestOfSchema,
} from "./brackets.admin.validation.ts";

const lockField = (description: string) =>
  z.union([advisorySchema, z.null()]).openapi({ example: null, description });

const adminBracketSlotSchema = publicBracketSlotSchema
  .extend({
    swapLock: lockField(
      "Null when this slot can be swapped. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `SLOT_NOT_INITIAL`, `SERIES_HAS_GAMES`.",
    ),
  })
  .openapi("AdminBracketSlot");

const adminBracketSeriesSchema = publicBracketSeriesSchema
  .extend({
    teamA: adminBracketSlotSchema,
    teamB: adminBracketSlotSchema,
    addGameLock: lockField(
      "Null when a game can be added to this series. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `SERIES_NOT_READY`, `SERIES_DECIDED`, " +
        "`SERIES_GAME_LIMIT_REACHED`.",
    ),
  })
  .openapi("AdminBracketSeries");

const adminBracketRoundSchema = z
  .object({
    roundNumber: z.number().openapi({ example: 1 }),
    bestOf: z.number().openapi({ example: 1 }),
    bestOfLock: lockField(
      "Null when `bestOf` of this round can be changed. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `ROUND_STARTED`, `BEST_OF_TOO_SMALL`.",
    ),
    series: z.array(adminBracketSeriesSchema),
  })
  .openapi("AdminBracketRound");

const adminBracketSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    status: z.enum(["DRAFT", "PUBLISHED"]).openapi({ example: "DRAFT" }),
    size: z.number().openapi({ example: 8 }),
    totalRounds: z.number().openapi({ example: 3 }),
    seeds: z.array(bracketSeedEntrySchema),
    rounds: z.array(adminBracketRoundSchema),
    issues: z.array(advisorySchema).openapi({
      description:
        "Informational and warning advisories; `[]` when none. Codes: " +
        "`BYE_SUMMARY` (INFO), `SAME_GROUP_MATCHUP` (WARNING).",
    }),
    publishLock: lockField(
      "Null when bracket can be published. Codes: `FINISHED`, `LEAGUE_NOT_ACTIVE`.",
    ),
    unpublishLock: lockField(
      "Null when bracket can return to DRAFT. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `BRACKET_STARTED`.",
    ),
    deleteLock: lockField(
      "Null when bracket can be deleted. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `BRACKET_STARTED`.",
    ),
  })
  .openapi("AdminBracket");

const adminBracketResponseSchema = z
  .object({
    edition: editionSummarySchema,
    bracket: z.union([adminBracketSchema, z.null()]),
    createLock: lockField(
      "Null when a bracket can be created. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `FORMAT_NOT_SET`, `ALREADY_EXISTS`, " +
        "`GROUPS_INCOMPLETE`, `MIN_TEAMS_REQUIRED`.",
    ),
  })
  .openapi("AdminBracketResponse");

const previewSeedSchema = z
  .object({
    seed: z.number().openapi({ example: 1 }),
    leagueTeamId: z.number().openapi({ example: 10 }),
    groupId: z.number().openapi({ example: 3 }),
    groupName: z.string().openapi({ example: "گروه الف" }),
    rankInGroup: z.number().openapi({ example: 1 }),
    played: z.number().openapi({ example: 3 }),
    won: z.number().openapi({ example: 3 }),
    lost: z.number().openapi({ example: 0 }),
    points: z.number().openapi({ example: 6 }),
    pointsFor: z.number().openapi({ example: 240 }),
    pointsAgainst: z.number().openapi({ example: 190 }),
    difference: z.number().openapi({ example: 50 }),
    avgPoints: z.number().openapi({ example: 2 }),
    avgDifference: z.number().openapi({ example: 16.67 }),
    avgPointsFor: z.number().openapi({ example: 80 }),
    isBye: z.boolean().openapi({ example: true }),
    team: bracketTeamSummarySchema,
    organization: bracketOrganizationSummarySchema,
  })
  .openapi("BracketPreviewSeed");

const previewCandidateSchema = z
  .object({
    leagueTeamId: z.number().openapi({ example: 10 }),
    team: bracketTeamSummarySchema,
    organization: bracketOrganizationSummarySchema,
  })
  .openapi("BracketPreviewCandidate");

const adminBracketPreviewSchema = z
  .object({
    edition: editionSummarySchema,
    createLock: lockField(
      "Null when a bracket can be created. Codes: `FINISHED`, " +
        "`LEAGUE_NOT_ACTIVE`, `FORMAT_NOT_SET`, `ALREADY_EXISTS`, " +
        "`GROUPS_INCOMPLETE`, `MIN_TEAMS_REQUIRED`.",
    ),
    canCreate: z.boolean().openapi({ example: true }),
    mode: z.enum(["GROUPED", "KNOCKOUT_ONLY"]).nullable().openapi({ example: "GROUPED" }),
    size: z.number().openapi({ example: 8 }),
    totalRounds: z.number().openapi({ example: 3 }),
    byeCount: z.number().openapi({ example: 2 }),
    firstRoundSeriesCount: z.number().openapi({ example: 2 }),
    seeds: z.array(previewSeedSchema),
    candidates: z.array(previewCandidateSchema),
    issues: z.array(advisorySchema),
  })
  .openapi("AdminBracketPreview");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");

function jsonError(status: number, message: string) {
  return {
    "application/json": { schema: errorResponseSchema(status, message) },
  };
}

function bracketErrors(options: {
  permission: string;
  notFound?: { description: string; message: string };
  badRequest?: { description: string; message: string };
  conflict?: { description: string; message: string };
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
      description: options.notFound?.description ?? "League not found",
      content: jsonError(
        404,
        options.notFound?.message ?? messages.error.leagueEdition.notFound,
      ),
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
  path: "/admin/league-editions/{editionId}/bracket",
  tags: ["Admin - Bracket"],
  summary: "Get knockout bracket (admin)",
  description:
    "Returns `{ edition, bracket, createLock }`. Includes all rounds, series, " +
    "initial seed entries, advisories, and action locks.",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Bracket fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketResponseSchema, {
            messageExample: messages.success.bracket.found,
          }),
        },
      },
    },
    ...bracketErrors({ permission: "brackets.view" }),
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/bracket/preview",
  tags: ["Admin - Bracket"],
  summary: "Preview bracket seeding and structure before creation (admin)",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Preview built",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketPreviewSchema, {
            messageExample: messages.success.bracket.preview,
          }),
        },
      },
    },
    ...bracketErrors({ permission: "brackets.create" }),
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/bracket",
  tags: ["Admin - Bracket"],
  summary: "Create knockout bracket in DRAFT status (admin)",
  request: {
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: createBracketSchema } } },
  },
  responses: {
    "201": {
      description: "Bracket created",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketResponseSchema, {
            statusCode: 201,
            messageExample: messages.success.bracket.created,
          }),
        },
      },
    },
    ...bracketErrors({
      permission: "brackets.create",
      badRequest: {
        description: "Validation error or invalid seeds for edition format",
        message: messages.error.bracket.seedsInvalid,
      },
      conflict: {
        description:
          "League finished/not active, format not set, bracket already exists, " +
          "groups incomplete, or fewer than 2 teams",
        message: messages.error.bracket.groupsIncomplete,
      },
    }),
  },
});

registry.registerPath({
  method: "patch",
  path: "/admin/league-editions/{editionId}/bracket/rounds/{roundNumber}",
  tags: ["Admin - Bracket"],
  summary: "Update bestOf for a bracket round (admin)",
  request: {
    params: roundNumberParamSchema,
    body: {
      content: { "application/json": { schema: updateRoundBestOfSchema } },
    },
  },
  responses: {
    "200": {
      description: "Round updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketResponseSchema, {
            messageExample: messages.success.bracket.roundUpdated,
          }),
        },
      },
    },
    ...bracketErrors({
      permission: "brackets.update",
      badRequest: {
        description: "Invalid bestOf value",
        message: messages.error.bracket.bestOfInvalid,
      },
      notFound: {
        description: "League, bracket, or round not found",
        message: messages.error.bracket.roundNotFound,
      },
      conflict: {
        description:
          "League finished/not active, round already started, or bestOf below existing games",
        message: messages.error.bracket.roundStarted,
      },
    }),
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/bracket/swap",
  tags: ["Admin - Bracket"],
  summary: "Swap two initial bracket slots (including Byes) (admin)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: swapBracketSlotsSchema } },
    },
  },
  responses: {
    "200": {
      description: "Slots swapped",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketResponseSchema, {
            messageExample: messages.success.bracket.swapped,
          }),
        },
      },
    },
    ...bracketErrors({
      permission: "brackets.update",
      badRequest: {
        description: "Validation error or same slot target",
        message: messages.error.bracket.swapSameSlot,
      },
      notFound: {
        description: "League, bracket, or series slot not found",
        message: messages.error.bracket.swapSlotNotFound,
      },
      conflict: {
        description:
          "League finished/not active, slot is not an initial entry, or a " +
          "series already has non-canceled games",
        message: messages.error.bracket.swapSeriesHasGames,
      },
    }),
  },
});

registry.registerPath({
  method: "patch",
  path: "/admin/league-editions/{editionId}/bracket/status",
  tags: ["Admin - Bracket"],
  summary: "Publish or unpublish the bracket (admin)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: updateBracketStatusSchema } },
    },
  },
  responses: {
    "200": {
      description: "Bracket status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(adminBracketResponseSchema, {
            messageExample: messages.success.bracket.statusUpdated,
          }),
        },
      },
    },
    ...bracketErrors({
      permission: "brackets.update",
      badRequest: {
        description: "Invalid status",
        message: "Validation error",
      },
      notFound: {
        description: "League or bracket not found",
        message: messages.error.bracket.notFound,
      },
      conflict: {
        description:
          "League finished/not active, or unpublishing after bracket games started",
        message: messages.error.bracket.started,
      },
    }),
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/bracket",
  tags: ["Admin - Bracket"],
  summary: "Delete the bracket (admin)",
  description:
    "Deletes the bracket, its rounds/series, and any unstarted/canceled " +
    "bracket games. Blocked once any bracket game is LIVE or FINISHED.",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Bracket deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ deleted: z.boolean().openapi({ example: true }) }),
            { messageExample: messages.success.bracket.deleted },
          ),
        },
      },
    },
    ...bracketErrors({
      permission: "brackets.delete",
      notFound: {
        description: "League or bracket not found",
        message: messages.error.bracket.notFound,
      },
      conflict: {
        description:
          "League finished/not active, or bracket games have already started",
        message: messages.error.bracket.started,
      },
    }),
  },
});
