import { z } from "zod";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { advisorySchema } from "../../../swagger/advisory.docs.ts";
import {
  createRequestSchema,
  MEMBERSHIP_REQUEST_STATUS_VALUES,
  rejectRequestSchema,
  requestIdParamSchema,
} from "./membership-requests.validation.ts";

export const membershipRequestItemSchema = z
  .object({
    itemType: z.literal("TEAM_INVITE").optional(),
    id: z.number().int(),
    kind: z.enum(["TEAM_INVITE"]),
    status: z.enum(MEMBERSHIP_REQUEST_STATUS_VALUES),
    role: z.enum(["COACH", "PLAYER"]),
    jerseyNumber: z.number().int().nullable(),
    isHeadCoach: z.boolean(),
    note: z.string().nullable(),
    responseNote: z.string().nullable(),
    expiresAt: z.string().nullable(),
    remainingDays: z.number().int().nullable(),
    respondedAt: z.string().nullable(),
    resultingMemberId: z.number().int().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    organization: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
    }),
    team: z.object({
      id: z.number().int(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      ageCategory: z
        .object({ id: z.number().int(), name: z.string() })
        .nullable(),
    }),
    targetUser: z.object({
      id: z.number().int(),
      fullName: z.string(),
      phone: z.string().nullable(),
      avatarUrl: z.string().nullable(),
    }),
    requestedBy: z.object({
      id: z.number().int(),
      fullName: z.string(),
      avatarUrl: z.string().nullable(),
      role: z.enum(["MANAGER", "HEAD_COACH", "COACH"]).nullable(),
    }),
    respondedBy: z
      .object({ id: z.number().int(), fullName: z.string() })
      .nullable(),
    otherSeasonTeams: z.array(
      z.object({ id: z.number().int(), name: z.string() }),
    ),
    advisories: z.array(advisorySchema),
    can: z.object({
      accept: z.boolean(),
      reject: z.boolean(),
      cancel: z.boolean(),
    }),
  })
  .openapi("MembershipRequestItem");

const createRequestResponseDataSchema = z.union([
  z.object({
    mode: z.literal("REQUEST"),
    request: membershipRequestItemSchema,
  }),
  z.object({
    mode: z.literal("DIRECT"),
    member: z.object({ id: z.number().int() }).passthrough(),
  }),
]);

const acceptDataSchema = z.object({
  request: membershipRequestItemSchema,
  member: z.object({ id: z.number().int() }).passthrough(),
  jerseyCleared: z.boolean(),
});

const TAG = "Membership Requests";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, "NotFound");
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "post",
  path: "/requests",
  tags: [TAG],
  summary: "Send a team membership invite (or add directly when an organization manager invites themselves)",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { "application/json": { schema: createRequestSchema } },
    },
  },
  responses: {
    201: {
      description: "Membership invite created or direct membership added",
      content: {
        "application/json": {
          schema: successResponseSchema(createRequestResponseDataSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Team or user not found", content: { "application/json": { schema: notFound } } },
    409: {
      description: "Conflict (already a member, jersey conflict, or pending invite exists)",
      content: { "application/json": { schema: conflict } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/accept",
  tags: [TAG],
  summary: "Accept a team membership invite",
  security: [{ bearerAuth: [] }],
  request: { params: requestIdParamSchema },
  responses: {
    200: {
      description: "Invite accepted",
      content: {
        "application/json": {
          schema: successResponseSchema(acceptDataSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Invalid status or request expired", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/reject",
  tags: [TAG],
  summary: "Reject a team membership invite",
  security: [{ bearerAuth: [] }],
  request: {
    params: requestIdParamSchema,
    body: {
      required: false,
      content: { "application/json": { schema: rejectRequestSchema } },
    },
  },
  responses: {
    200: {
      description: "Invite rejected",
      content: {
        "application/json": {
          schema: successResponseSchema(membershipRequestItemSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Invalid status or request expired", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/requests/{requestId}/cancel",
  tags: [TAG],
  summary: "Cancel a pending team membership invite",
  security: [{ bearerAuth: [] }],
  request: { params: requestIdParamSchema },
  responses: {
    200: {
      description: "Invite canceled",
      content: {
        "application/json": {
          schema: successResponseSchema(membershipRequestItemSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Request not found", content: { "application/json": { schema: notFound } } },
    409: { description: "Invalid status or request expired", content: { "application/json": { schema: conflict } } },
  },
});
