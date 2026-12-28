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
import {
  adminRegistrationRequestsQuerySchema,
  registrationRequestIdParamSchema,
  rejectLeagueRegistrationRequestSchema,
} from "../admin/league-registration-requests.admin.validation.ts";
import { adminLeagueRegistrationRequestSchema } from "../admin/league-registration-requests.admin.docs.ts";

const TAG = "Organizer - Registration Requests";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, messages.error.leagueRegistrationRequest.notFound);
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/registration-requests",
  tags: [TAG],
  summary: "List registration requests and invites for the active organizer's editions",
  request: {
    headers: organizerIdHeaderSchema,
    query: adminRegistrationRequestsQuerySchema,
  },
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
    403: { description: "Missing permission: league-registrations.view or league-teams.view", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/registration-requests/summary",
  tags: [TAG],
  summary: "Pending CLUB_REQUEST counter for the active organizer",
  request: { headers: organizerIdHeaderSchema },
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
  path: "/organizer/registration-requests/{requestId}/approve",
  tags: [TAG],
  summary: "Approve a pending CLUB_REQUEST owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: registrationRequestIdParamSchema,
  },
  responses: {
    200: {
      description: "Request approved",
      content: {
        "application/json": {
          schema: successResponseSchema(adminLeagueRegistrationRequestSchema, {
            messageExample: messages.success.leagueRegistrationRequest.approved,
          }),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: league-registrations.review", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/registration-requests/{requestId}/reject",
  tags: [TAG],
  summary: "Reject a pending CLUB_REQUEST owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: registrationRequestIdParamSchema,
    body: {
      required: false,
      content: { "application/json": { schema: rejectLeagueRegistrationRequestSchema } },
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
    409: { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/registration-requests/{requestId}/cancel",
  tags: [TAG],
  summary: "Cancel a pending ORGANIZER_INVITE owned by the active organizer",
  request: {
    headers: organizerIdHeaderSchema,
    params: registrationRequestIdParamSchema,
  },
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
    403: { description: "Missing permission: league-teams.create or league-registrations.review", content: { "application/json": { schema: forbidden } } },
    404: { description: "Invite not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});
