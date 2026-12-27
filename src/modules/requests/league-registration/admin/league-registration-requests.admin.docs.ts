import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { paginatedResponseSchema } from "../../../../shared/schemas.validation.ts";
import {
  adminRegistrationRequestsQuerySchema,
  registrationRequestIdParamSchema,
  rejectLeagueRegistrationRequestSchema,
} from "./league-registration-requests.admin.validation.ts";
import { leagueRegistrationEditionSummarySchema } from "../league-registration-requests.docs.ts";
import {
  LEAGUE_REGISTRATION_DIRECTION_VALUES,
  LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES,
} from "../lib/league-registration-request.rules.ts";

export const adminLeagueRegistrationRequestSchema = z
  .object({
    id: z.number().int(),
    direction: z.enum(LEAGUE_REGISTRATION_DIRECTION_VALUES),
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
      status: z.enum(["ACTIVE", "INACTIVE", "DELETED"]),
      ageCategory: z
        .object({ id: z.number().int(), name: z.string() })
        .nullable(),
    }),
    organization: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      status: z.enum(["ACTIVE", "INACTIVE", "DELETED"]),
    }),
    requestedBy: z.object({
      id: z.number().int(),
      fullName: z.string(),
      phone: z.string().nullable(),
      avatarUrl: z.string().nullable(),
    }),
    reviewedBy: z
      .object({ id: z.number().int(), fullName: z.string() })
      .nullable(),
    activeMembersCount: z.number().int(),
    eligiblePlayersCount: z.number().int(),
    approveLock: z.union([advisorySchema, z.null()]),
    rejectLock: z.union([advisorySchema, z.null()]),
    cancelLock: z.union([advisorySchema, z.null()]),
    issues: z.array(advisorySchema),
  })
  .openapi("AdminLeagueRegistrationRequestItem");

const TAG = "Admin - League Registration Requests";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, "NotFound");
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/admin/league-registration-requests",
  tags: [TAG],
  summary: "List league registration requests (admin, FIFO when status=PENDING)",
  description:
    "Admin responses carry lock advisories (`approveLock`, `rejectLock`, `issues`) instead of `can` flags.",
  request: { query: adminRegistrationRequestsQuerySchema },
  responses: {
    200: {
      description: "Registration requests fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(adminLeagueRegistrationRequestSchema),
            { messageExample: messages.success.leagueRegistrationRequest.list },
          ),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Missing permission: league-registrations.view", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-registration-requests/summary",
  tags: [TAG],
  summary: "Pending league registration requests counter (admin sidebar)",
  responses: {
    200: {
      description: "Pending count fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ pendingCount: z.number().int() }),
            { messageExample: messages.success.leagueRegistrationRequest.summary },
          ),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Missing permission: league-registrations.view", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-registration-requests/{requestId}/approve",
  tags: [TAG],
  summary: "Approve a pending league registration request (admin)",
  request: { params: registrationRequestIdParamSchema },
  responses: {
    200: {
      description: "Approved and team registered in edition",
      content: {
        "application/json": {
          schema: successResponseSchema(adminLeagueRegistrationRequestSchema, {
            messageExample: messages.success.leagueRegistrationRequest.approved,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Missing permission: league-registrations.review", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Capacity full, not pending, or edition closed", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-registration-requests/{requestId}/reject",
  tags: [TAG],
  summary: "Reject a pending CLUB_REQUEST with optional reason (admin)",
  request: {
    params: registrationRequestIdParamSchema,
    body: {
      required: false,
      content: {
        "application/json": { schema: rejectLeagueRegistrationRequestSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Request rejected",
      content: {
        "application/json": {
          schema: successResponseSchema(adminLeagueRegistrationRequestSchema, {
            messageExample: messages.success.leagueRegistrationRequest.rejected,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Missing permission: league-registrations.review", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Not pending or wrong direction", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-registration-requests/{requestId}/cancel",
  tags: [TAG],
  summary: "Cancel a pending ORGANIZER_INVITE (admin)",
  request: { params: registrationRequestIdParamSchema },
  responses: {
    200: {
      description: "Invite canceled",
      content: {
        "application/json": {
          schema: successResponseSchema(adminLeagueRegistrationRequestSchema, {
            messageExample: messages.success.leagueRegistrationRequest.inviteCanceled,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Missing permission: league-teams.create | league-registrations.review", content: { "application/json": { schema: forbidden } } },
    404: { description: "Invite not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Not pending or wrong direction", content: { "application/json": { schema: conflict } } },
  },
});
