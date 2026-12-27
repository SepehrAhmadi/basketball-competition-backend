import { z } from "zod";
import { messages } from "../../../../../language/message.ts";
import { registry } from "../../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../../swagger/helpers.ts";
import {
  editionIdParamSchema,
  adminLeagueEditionListQuerySchema,
  createLeagueEditionSchema,
  updateLeagueEditionSchema,
  updateLeagueEditionStatusSchema,
} from "./league-editions.admin.validation.ts";
import { leagueEditionSchema as baseLeagueSchema } from "../../league-editions.docs.ts";
import { paginatedResponseSchema } from "../../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../../swagger/advisory.docs.ts";

const editionLockSchema = z.union([advisorySchema, z.null()]);
const leagueEditionSchema = baseLeagueSchema
  .omit({ can: true, registerLock: true })
  .extend({
    pendingRequestsCount: z.number().int().openapi({ example: 3 }),
    pendingInvitesCount: z.number().int().openapi({ example: 1 }),
    deleteLock: editionLockSchema.openapi({
      example: null,
      description:
        "Null when the edition can be deleted. Codes: STATUS_NOT_DELETABLE, HAS_TEAMS, HAS_GAMES, HAS_BRACKET, HAS_PENDING_REQUESTS.",
    }),
    registrationModeLock: editionLockSchema.openapi({
      example: null,
      description:
        "Null when registrationMode can be changed. Codes: HAS_PENDING_REQUESTS.",
    }),
    statusOptions: z
      .array(
        z.object({
          status: z.enum(["INACTIVE", "REGISTRATION", "ACTIVE", "FINISHED"]),
          lock: editionLockSchema,
        }),
      )
      .openapi({
        description:
          "One entry per status; the current status always has a null lock. Codes: HAS_GAMES, HAS_BRACKET, DEADLINE_REQUIRED, MIN_TEAMS, TEAM_WITHOUT_PLAYERS.",
      }),
  })
  .openapi("AdminLeagueEdition");

const leagueListDataSchema = paginatedResponseSchema(leagueEditionSchema);

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad request");
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/admin/league-editions",
  tags: ["Admin - League Editions"],
  summary: "List league editions (admin, paginated)",
  request: { query: adminLeagueEditionListQuerySchema },
  responses: {
    "200": {
      description: "League editions fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueListDataSchema, {
            messageExample: messages.success.leagueEdition.list,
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
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}",
  tags: ["Admin - League Editions"],
  summary: "Get a single league edition (admin)",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League edition found",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueEditionSchema, {
            messageExample: messages.success.leagueEdition.found,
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
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions",
  tags: ["Admin - League Editions"],
  summary: "Create a league edition (status INACTIVE without deadline, else REGISTRATION)",
  request: {
    body: {
      content: { "application/json": { schema: createLeagueEditionSchema } },
    },
  },
  responses: {
    "201": {
      description: "League edition created",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueEditionSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueEdition.created,
          }),
        },
      },
    },
    "400": {
      description:
        "Validation error, unknown field, date order error, or cutoffMissing (no age-category cutoff for this series' category and the season)",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            400,
            messages.error.leagueEdition.cutoffMissing,
          ),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: leagues.create",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League series or season not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            404,
            messages.error.leagueSeries.notFound,
          ),
        },
      },
    },
    "409": {
      description: "An edition for this series and season already exists",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            409,
            messages.error.leagueEdition.alreadyExists,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}",
  tags: ["Admin - League Editions"],
  summary: "Update a league edition (admin)",
  description:
    "Body is strict: `seriesId`, `seasonId`, `name` and `ageCategoryCutoffId` are rejected (400).",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: updateLeagueEditionSchema } },
    },
  },
  responses: {
    "200": {
      description: "League edition updated",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueEditionSchema, {
            messageExample: messages.success.leagueEdition.updated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error, unknown field or date order error",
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
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description: "Date-related conflict",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            409,
            messages.error.leagueEdition.finishedLocked,
          ),
        },
      },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/admin/league-editions/{editionId}/status",
  tags: ["Admin - League Editions"],
  summary: "Change league edition status (admin)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: updateLeagueEditionStatusSchema } },
    },
  },
  responses: {
    "200": {
      description: "League edition status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueEditionSchema, {
            messageExample: messages.success.leagueEdition.statusUpdated,
          }),
        },
      },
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
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description:
        "Minimum teams or players requirement not met, or the edition has " +
        "games and the target status is INACTIVE or REGISTRATION " +
        "(`leagueEdition.hasGames`; an edition with games only moves between " +
        "ACTIVE and FINISHED)",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}",
  tags: ["Admin - League Editions"],
  summary: "Delete a league edition (admin)",
  request: { params: editionIdParamSchema },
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
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: leagues.delete",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description:
        "Edition has teams, games (`leagueEdition.hasGames`) or other dependents",
      content: { "application/json": { schema: conflictError } },
    },
  },
});
