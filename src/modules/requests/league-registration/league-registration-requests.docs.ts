import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { advisorySchema } from "../../../swagger/advisory.docs.ts";
import { editionSummarySchema } from "../../../swagger/edition-summary.docs.ts";
import {
  createLeagueRegistrationRequestSchema,
  editionIdParamSchema,
  editionRegistrationRequestParamSchema,
  registrationRequestIdParamSchema,
} from "./league-registration-requests.validation.ts";
import { LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES } from "./lib/league-registration-request.rules.ts";

export const leagueRegistrationEditionSummarySchema = editionSummarySchema.extend({
  teamsCount: z.number().int(),
  remainingSlots: z.number().int().nullable(),
});

export const userLeagueRegistrationRequestItemSchema = z
  .object({
    itemType: z.literal("LEAGUE_REGISTRATION"),
    id: z.number().int(),
    status: z.enum(LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES),
    note: z.string().nullable(),
    responseNote: z.string().nullable(),
    resultingLeagueTeamId: z.number().int().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    reviewedAt: z.string().nullable(),
    edition: leagueRegistrationEditionSummarySchema,
    team: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      ageCategory: z
        .object({ id: z.number().int(), name: z.string() })
        .nullable(),
    }),
    organization: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
    }),
    requestedBy: z.object({
      id: z.number().int(),
      fullName: z.string(),
      avatarUrl: z.string().nullable(),
    }),
    reviewedBy: z
      .object({ id: z.number().int(), fullName: z.string() })
      .nullable(),
    issues: z.array(advisorySchema),
    can: z.object({
      cancel: z.boolean(),
    }),
  })
  .openapi("UserLeagueRegistrationRequestItem");

const TAG = "League Registration Requests";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, "NotFound");
const conflict = errorResponseSchema(409, "Conflict");
const badRequest = errorResponseSchema(400, "BadRequest");

registry.registerPath({
  method: "post",
  path: "/league-editions/{editionId}/registration-requests",
  tags: [TAG],
  summary: "Send a team registration request for an APPROVAL_REQUIRED edition (manager)",
  security: [{ bearerAuth: [] }],
  request: {
    params: editionIdParamSchema,
    body: {
      content: {
        "application/json": { schema: createLeagueRegistrationRequestSchema },
      },
    },
  },
  responses: {
    201: {
      description: "Registration request submitted",
      content: {
        "application/json": {
          schema: successResponseSchema(userLeagueRegistrationRequestItemSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueRegistrationRequest.created,
          }),
        },
      },
    },
    400: { description: "Invalid team state or no season roster", content: { "application/json": { schema: badRequest } } },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Not manager of team organization", content: { "application/json": { schema: forbidden } } },
    404: { description: "Edition or team not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Capacity full, duplicate pending request, or mode mismatch", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/registration-requests/my",
  tags: [TAG],
  summary: "List caller's managed organization registration requests for an edition",
  security: [{ bearerAuth: [] }],
  request: { params: editionIdParamSchema },
  responses: {
    200: {
      description: "Registration requests fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({
              edition: editionSummarySchema,
              items: z.array(userLeagueRegistrationRequestItemSchema),
            }),
            { messageExample: messages.success.leagueRegistrationRequest.list },
          ),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    404: { description: "Edition not found", content: { "application/json": { schema: notFound } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/league-editions/{editionId}/registration-requests/{requestId}/cancel",
  tags: [TAG],
  summary: "Cancel a pending league registration request (edition scoped)",
  security: [{ bearerAuth: [] }],
  request: { params: editionRegistrationRequestParamSchema },
  responses: {
    200: {
      description: "Registration request canceled",
      content: {
        "application/json": {
          schema: successResponseSchema(userLeagueRegistrationRequestItemSchema, {
            messageExample: messages.success.leagueRegistrationRequest.canceled,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Not pending", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/league-registration-requests/{requestId}/cancel",
  tags: [TAG],
  summary: "Cancel a pending league registration request",
  security: [{ bearerAuth: [] }],
  request: { params: registrationRequestIdParamSchema },
  responses: {
    200: {
      description: "Registration request canceled",
      content: {
        "application/json": {
          schema: successResponseSchema(userLeagueRegistrationRequestItemSchema, {
            messageExample: messages.success.leagueRegistrationRequest.canceled,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Not pending", content: { "application/json": { schema: conflict } } },
  },
});
