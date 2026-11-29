import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import {
  GROUP_ROUND_TYPE_VALUES,
  LEAGUE_FORMAT_VALUES,
} from "../lib/format.rules.ts";
import {
  editionIdParamSchema,
  updateFormatSchema,
} from "./format.admin.validation.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";

const leagueFormatValueSchema = z
  .enum(LEAGUE_FORMAT_VALUES)
  .openapi("LeagueFormatValue");

const groupRoundTypeValueSchema = z
  .enum(GROUP_ROUND_TYPE_VALUES)
  .openapi("GroupRoundTypeValue");

const leagueFormatSchema = z
  .object({
    leagueEditionId: z.number().openapi({ example: 1 }),
    format: leagueFormatValueSchema
      .nullable()
      .openapi({ example: "GROUPS_KNOCKOUT" }),
    winPoints: z.number().openapi({ example: 2 }),
    lossPoints: z.number().openapi({ example: 1 }),
    groupRoundType: groupRoundTypeValueSchema
      .nullable()
      .openapi({ example: "ONE_ROUND" }),
    defaultQualifiersPerGroup: z
      .number()
      .nullable()
      .openapi({ example: 2 }),
    lock: z
      .union([advisorySchema, z.null()])
      .openapi({
        example: null,
        description:
          "Null when the format is editable. Codes: `FINISHED` (league is " +
          "finished) and `HAS_GAMES` (the league already has games).",
      }),
  })
  .openapi("LeagueFormat");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad request");
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/format",
  tags: ["Admin - League Format"],
  summary: "Get the competition format of a league (admin)",
  description:
    "`format: null` means the structure has not been configured yet. In that " +
    "case `groupRoundType` and `defaultQualifiersPerGroup` are also null and " +
    "points are the defaults (2/1). `lock` is non-null when the format cannot " +
    "be edited; render `lock.message` and use `lock.code` for icon/color.",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League format fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueFormatSchema, {
            messageExample: messages.success.leagueFormat.found,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: leagues.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}/format",
  tags: ["Admin - League Format"],
  summary: "Replace the competition format of a league (admin)",
  description:
    "Replaces the whole format object. `groupRoundType` and " +
    "`defaultQualifiersPerGroup` are required for group formats and ignored " +
    "(stored as null) for `KNOCKOUT_ONLY`. `winPoints` and `lossPoints` are " +
    "required. `winPoints` must be greater than `lossPoints`. Locked when the " +
    "league is FINISHED or has games. Whole-object replace.",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: updateFormatSchema } },
    },
  },
  responses: {
    "200": {
      description: "League format updated",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueFormatSchema, {
            messageExample: messages.success.leagueFormat.updated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: leagues.update",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description:
        "League is FINISHED, has games, has groups while switching to " +
        "KNOCKOUT_ONLY, or has more than one group while switching to " +
        "SINGLE_GROUP_KNOCKOUT",
      content: { "application/json": { schema: conflictError } },
    },
  },
});
