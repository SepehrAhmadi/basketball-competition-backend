import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  idParamSchema,
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../shared/schemas.validation.ts";
import { organizerTypeSchema } from "../../organizers/organizers.validation.ts";
import { organizerMemberItemSchema } from "../../organizers/members/organizer-members.docs.ts";
import {
  createOrganizerInviteSchema,
  inviteRequestIdParamSchema,
  listOrganizerInvitesQuerySchema,
  organizerInviteStatusSchema,
  rejectOrganizerInviteSchema,
} from "./organizer-invite-requests.validation.ts";

export const organizerMemberInviteItemSchema = z
  .object({
    itemType: z.literal("ORGANIZER_INVITE"),
    id: z.number().openapi({ example: 1 }),
    status: organizerInviteStatusSchema.openapi({ example: "PENDING" }),
    note: z.string().nullable(),
    responseNote: z.string().nullable(),
    expiresAt: z.string().nullable(),
    remainingDays: z.number().int().nullable(),
    respondedAt: z.string().nullable(),
    resultingMemberId: z.number().int().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    organizer: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "Tehran Basketball Board" }),
      slug: z.string().openapi({ example: "tehran-basketball" }),
      organizerType: organizerTypeSchema,
      verificationBadge: z.enum(["NONE", "VERIFIED", "OFFICIAL"]),
      logoUrl: z.string().nullable(),
    }),
    roles: z.array(
      z.object({
        id: z.number().nullable().openapi({ example: 2 }),
        name: z.string().openapi({ example: "آمارگیر زنده" }),
      }),
    ),
    targetUser: z.object({
      id: z.number().openapi({ example: 15 }),
      fullName: z.string().openapi({ example: "Reza Karimi" }),
      phone: z.string().nullable().openapi({ example: "09123456789" }),
      avatarUrl: z.string().nullable(),
    }),
    invitedBy: z.object({
      id: z.number().openapi({ example: 1 }),
      fullName: z.string().openapi({ example: "Admin User" }),
      avatarUrl: z.string().nullable(),
    }),
    can: z.object({
      accept: z.boolean(),
      reject: z.boolean(),
      cancel: z.boolean(),
    }),
  })
  .openapi("OrganizerMemberInviteItem");

const acceptInviteResponseSchema = z
  .object({
    request: organizerMemberInviteItemSchema,
    member: organizerMemberItemSchema,
  })
  .openapi("AcceptOrganizerInviteResponse");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, messages.error.organizer.notMember);

registry.registerPath({
  method: "get",
  path: "/organizer/members/invites",
  tags: ["Organizer Members"],
  summary: "List staff invitations sent by the active organizer",
  description:
    "Paginated list of outgoing staff invitations for the active organizer workspace (`X-Organizer-Id`). Automatically expires stale pending invites before listing. Requires `organizer.members.view`.",
  request: {
    headers: organizerIdHeaderSchema,
    query: listOrganizerInvitesQuerySchema,
  },
  responses: {
    "200": {
      description: "Organizer member invites list",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerMemberInviteItemSchema),
            { messageExample: messages.success.organizerInvite.list },
          ),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Forbidden",
      content: { "application/json": { schema: forbiddenError } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/members/invites",
  tags: ["Organizer Members"],
  summary: "Invite a registered user to join the organizer as staff",
  description:
    "Consent-first staff invitation by registered Iranian mobile phone number and one or more organizer roles. The invited user receives the request in `/api/v1/requests/incoming` and becomes an `OrganizerMember` only upon accepting. Invites expire after 7 days. Requires `organizer.members.manage`.",
  request: {
    headers: organizerIdHeaderSchema,
    body: {
      content: { "application/json": { schema: createOrganizerInviteSchema } },
    },
  },
  responses: {
    "201": {
      description: "Staff invitation created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberInviteItemSchema, {
            statusCode: 201,
            messageExample: messages.success.organizerInvite.created,
          }),
        },
      },
    },
    "400": {
      description: "Validation error, inactive target user, or invalid role IDs",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerRole.someRolesNotFound),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission or privilege escalation attempt",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizerMember.privilegeEscalation),
        },
      },
    },
    "404": {
      description: "No registered user found with this phone number",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizerMember.userNotFound),
        },
      },
    },
    "409": {
      description: "User is already a member or has an active pending invite",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerInvite.duplicatePending),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/members/invites/{id}/cancel",
  tags: ["Organizer Members"],
  summary: "Cancel a pending staff invitation",
  description:
    "Cancels a PENDING staff invitation belonging to the active organizer workspace. Requires `organizer.members.manage`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Staff invitation canceled",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberInviteItemSchema, {
            messageExample: messages.success.organizerInvite.canceled,
          }),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Forbidden",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Invitation not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizerInvite.notFound),
        },
      },
    },
    "409": {
      description: "Invitation is not pending or has expired",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerInvite.cannotCancelNonPending),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer-invites/{requestId}/accept",
  tags: ["Requests"],
  summary: "Accept an incoming organizer staff invitation",
  description:
    "Allows the invited user to accept a PENDING organizer staff invitation, atomically creating their `OrganizerMember` record with all roles specified in the invitation.",
  request: {
    params: inviteRequestIdParamSchema,
  },
  responses: {
    "200": {
      description: "Invitation accepted and membership created",
      content: {
        "application/json": {
          schema: successResponseSchema(acceptInviteResponseSchema, {
            messageExample: messages.success.organizerInvite.accepted,
          }),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Only the invited user can respond",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizerInvite.notAuthorized),
        },
      },
    },
    "404": {
      description: "Invitation not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizerInvite.notFound),
        },
      },
    },
    "409": {
      description: "Not pending, expired, organizer suspended, or already a member",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerInvite.expired),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer-invites/{requestId}/reject",
  tags: ["Requests"],
  summary: "Reject an incoming organizer staff invitation",
  description:
    "Allows the invited user to reject a PENDING organizer staff invitation with an optional `responseNote`.",
  request: {
    params: inviteRequestIdParamSchema,
    body: {
      content: { "application/json": { schema: rejectOrganizerInviteSchema } },
    },
  },
  responses: {
    "200": {
      description: "Invitation rejected",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberInviteItemSchema, {
            messageExample: messages.success.organizerInvite.rejected,
          }),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Only the invited user can respond",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizerInvite.notAuthorized),
        },
      },
    },
    "404": {
      description: "Invitation not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizerInvite.notFound),
        },
      },
    },
    "409": {
      description: "Not pending or expired",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerInvite.notPending),
        },
      },
    },
  },
});
