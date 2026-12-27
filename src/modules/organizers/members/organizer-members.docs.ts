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
import { organizerPermissionSchema } from "../roles/organizer-roles.validation.ts";
import {
  listOrganizerMembersQuerySchema,
  organizerMemberStatusSchema,
  replaceMemberRolesSchema,
  transferOwnershipSchema,
  updateMemberStatusSchema,
} from "./organizer-members.validation.ts";

export const organizerMemberItemSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    organizerId: z.number().openapi({ example: 1 }),
    isOwner: z.boolean().openapi({ example: false }),
    status: organizerMemberStatusSchema.openapi({ example: "ACTIVE" }),
    user: z.object({
      id: z.number().openapi({ example: 12 }),
      fullName: z.string().openapi({ example: "Ali Rezaei" }),
      phone: z.string().nullable().openapi({ example: "09123456789" }),
      avatarUrl: z.string().nullable(),
      status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED", "DELETED"]),
    }),
    roles: z.array(
      z.object({
        id: z.number().openapi({ example: 3 }),
        name: z.string().openapi({ example: "آمارگیر زنده" }),
      }),
    ),
    permissions: z.array(organizerPermissionSchema),
    createdAt: z.date(),
    updatedAt: z.date(),
  })
  .openapi("OrganizerMember");

const transferOwnershipResponseSchema = z
  .object({
    newOwner: organizerMemberItemSchema,
    previousOwner: organizerMemberItemSchema,
  })
  .openapi("TransferOrganizerOwnershipResponse");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, messages.error.organizer.notMember);
const notFoundError = errorResponseSchema(404, messages.error.organizerMember.notFound);

registry.registerPath({
  method: "get",
  path: "/organizer/members",
  tags: ["Organizer Members"],
  summary: "List staff members of the active organizer",
  description:
    "Paginated list of members in the active organizer workspace (`X-Organizer-Id`), including their assigned roles and effective expanded permissions. Requires `organizer.members.view`.",
  request: {
    headers: organizerIdHeaderSchema,
    query: listOrganizerMembersQuerySchema,
  },
  responses: {
    "200": {
      description: "Organizer members list",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerMemberItemSchema),
            { messageExample: messages.success.organizerMember.list },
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
  method: "get",
  path: "/organizer/members/{id}",
  tags: ["Organizer Members"],
  summary: "Get details of a single organizer member",
  description:
    "Returns member profile, assigned roles, and effective expanded permissions. Requires `organizer.members.view`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Organizer member details",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberItemSchema, {
            messageExample: messages.success.organizerMember.found,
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
      description: "Member not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/members/{id}/roles",
  tags: ["Organizer Members"],
  summary: "Replace roles assigned to an organizer member",
  description:
    "Atomically replaces the multi-role assignment for a non-owner staff member. Effective permissions are computed as the union + transitive expansion of all assigned roles. Requires `organizer.members.manage`. Cannot target the OWNER or self, and non-owners cannot escalate privileges.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
    body: {
      content: { "application/json": { schema: replaceMemberRolesSchema } },
    },
  },
  responses: {
    "200": {
      description: "Member roles updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberItemSchema, {
            messageExample: messages.success.organizerMember.rolesUpdated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error, invalid role IDs, or owner/self target",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerMember.cannotModifyOwner),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Forbidden or privilege escalation attempt",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizerMember.privilegeEscalation),
        },
      },
    },
    "404": {
      description: "Member not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/members/{id}/status",
  tags: ["Organizer Members"],
  summary: "Suspend or reactivate an organizer member",
  description:
    "Updates a non-owner staff member's status (`ACTIVE` or `SUSPENDED`). Suspension takes effect immediately on the member's next request. Requires `organizer.members.manage`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
    body: {
      content: { "application/json": { schema: updateMemberStatusSchema } },
    },
  },
  responses: {
    "200": {
      description: "Member status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerMemberItemSchema, {
            messageExample: messages.success.organizerMember.statusUpdated,
          }),
        },
      },
    },
    "400": {
      description: "Cannot modify owner or self",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerMember.cannotModifyOwner),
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
      description: "Member not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/members/{id}",
  tags: ["Organizer Members"],
  summary: "Remove a staff member from the organizer",
  description:
    "Removes a non-owner staff member from the active organizer workspace. The OWNER cannot be removed (ownership must be transferred first). Requires `organizer.members.manage`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Member removed",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.organizerMember.removed,
          }),
        },
      },
    },
    "400": {
      description: "Cannot remove owner or self",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerMember.cannotModifyOwner),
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
      description: "Member not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/members/leave",
  tags: ["Organizer Members"],
  summary: "Leave the active organizer workspace",
  description:
    "Allows any active non-owner member to voluntarily leave the organizer workspace. The OWNER must transfer ownership before leaving.",
  request: {
    headers: organizerIdHeaderSchema,
  },
  responses: {
    "200": {
      description: "Left organizer workspace",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.organizerMember.left,
          }),
        },
      },
    },
    "400": {
      description: "Owner cannot leave without transferring ownership",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerMember.ownerCannotLeave),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Not an active member",
      content: { "application/json": { schema: forbiddenError } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/members/{id}/transfer-ownership",
  tags: ["Organizer Members"],
  summary: "Transfer organizer ownership to another active member",
  description:
    "OWNER-only atomic transfer of ownership to another ACTIVE member in the same organizer. Optionally assigns `previousOwnerRoleIds` to the outgoing owner so they retain specific staff roles after handing over ownership.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
    body: {
      content: { "application/json": { schema: transferOwnershipSchema } },
    },
  },
  responses: {
    "200": {
      description: "Ownership transferred",
      content: {
        "application/json": {
          schema: successResponseSchema(transferOwnershipResponseSchema, {
            messageExample: messages.success.organizerMember.ownershipTransferred,
          }),
        },
      },
    },
    "400": {
      description: "Invalid target member, inactive target, or ownership limit reached",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            400,
            messages.error.organizerMember.transferTargetMustBeActive,
          ),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Owner membership required",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizer.ownerRequired),
        },
      },
    },
    "404": {
      description: "Target member not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});
