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
} from "../../../shared/schemas.validation.ts";
import {
  createOrganizerRoleSchema,
  listOrganizerRolesQuerySchema,
  organizerPermissionSchema,
  updateOrganizerRoleSchema,
} from "./organizer-roles.validation.ts";

const permissionCatalogItemSchema = z.object({
  code: organizerPermissionSchema,
  label: z.string(),
  requires: z.array(organizerPermissionSchema),
});

const permissionCatalogGroupSchema = z
  .object({
    title: z.string(),
    permissions: z.array(permissionCatalogItemSchema),
  })
  .openapi("OrganizerPermissionCatalogGroup");

export const organizerRoleResponseSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    organizerId: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "آمارگیر زنده" }),
    description: z.string().nullable(),
    permissions: z.array(organizerPermissionSchema),
    membersCount: z.number().int().openapi({ example: 2 }),
    pendingInvitesCount: z.number().int().openapi({ example: 1 }),
    createdAt: z.date(),
    updatedAt: z.date(),
  })
  .openapi("OrganizerRole");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, messages.error.organizer.notMember);
const notFoundError = errorResponseSchema(404, messages.error.organizerRole.notFound);

registry.registerPath({
  method: "get",
  path: "/organizer/roles/permissions",
  tags: ["Organizer RBAC"],
  summary: "List organizer permission catalog",
  description:
    "Returns the grouped ORGANIZER_PERMISSION_CATALOG with Persian titles/labels and direct read requirements (`requires`) for each permission code. Requires `organizer.roles.view` or `organizer.members.view` (or OWNER).",
  request: {
    headers: organizerIdHeaderSchema,
  },
  responses: {
    "200": {
      description: "Organizer permission catalog",
      content: {
        "application/json": {
          schema: successResponseSchema(z.array(permissionCatalogGroupSchema), {
            messageExample: messages.success.organizerRole.catalogFetched,
          }),
        },
      },
    },
    "400": {
      description: "Missing or invalid X-Organizer-Id header",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizer.headerRequired),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing required organizer permission",
      content: { "application/json": { schema: forbiddenError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/roles",
  tags: ["Organizer RBAC"],
  summary: "List roles in the active organizer workspace",
  description:
    "Lists all roles belonging to the active organizer (`X-Organizer-Id`), including expanded permissions, assigned member count, and active pending invite count. Requires `organizer.roles.view` or `organizer.members.view`.",
  request: {
    headers: organizerIdHeaderSchema,
    query: listOrganizerRolesQuerySchema,
  },
  responses: {
    "200": {
      description: "Organizer roles list",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ items: z.array(organizerRoleResponseSchema) }),
            { messageExample: messages.success.organizerRole.list },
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
  path: "/organizer/roles/{id}",
  tags: ["Organizer RBAC"],
  summary: "Get a single organizer role",
  description:
    "Returns details of a role scoped to the active organizer workspace. Requires `organizer.roles.view`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Organizer role details",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerRoleResponseSchema, {
            messageExample: messages.success.organizerRole.found,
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
      description: "Role not found",
      content: { "application/json": { schema: notFoundError } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/roles",
  tags: ["Organizer RBAC"],
  summary: "Create a custom organizer role",
  description:
    "Creates a new role inside the active organizer workspace with expanded permissions. Requires `organizer.roles.manage`. Non-owners cannot create roles containing permissions they do not hold.",
  request: {
    headers: organizerIdHeaderSchema,
    body: {
      content: { "application/json": { schema: createOrganizerRoleSchema } },
    },
  },
  responses: {
    "201": {
      description: "Organizer role created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerRoleResponseSchema, {
            statusCode: 201,
            messageExample: messages.success.organizerRole.created,
          }),
        },
      },
    },
    "400": {
      description: "Validation error or role limit reached",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerRole.permissionsRequired),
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
          schema: errorResponseSchema(403, messages.error.organizerRole.privilegeEscalation),
        },
      },
    },
    "409": {
      description: "Duplicate role name in this organizer",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerRole.nameExists),
        },
      },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/roles/{id}",
  tags: ["Organizer RBAC"],
  summary: "Update an organizer role",
  description:
    "Updates a role's name, description, and/or permissions atomically (including seeded default roles). Requires `organizer.roles.manage`. Non-owners cannot edit roles granting permissions beyond their own.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
    body: {
      content: { "application/json": { schema: updateOrganizerRoleSchema } },
    },
  },
  responses: {
    "200": {
      description: "Organizer role updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerRoleResponseSchema, {
            messageExample: messages.success.organizerRole.updated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizerRole.updateFieldRequired),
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
          schema: errorResponseSchema(403, messages.error.organizerRole.privilegeEscalation),
        },
      },
    },
    "404": {
      description: "Role not found",
      content: { "application/json": { schema: notFoundError } },
    },
    "409": {
      description: "Duplicate role name in this organizer",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerRole.nameExists),
        },
      },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/roles/{id}",
  tags: ["Organizer RBAC"],
  summary: "Delete an organizer role",
  description:
    "Deletes a role in the active organizer workspace. Blocked with 409 Conflict if any member or active pending invite currently references this role. Requires `organizer.roles.manage`.",
  request: {
    headers: organizerIdHeaderSchema,
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Organizer role deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.organizerRole.deleted,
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
      description: "Role not found",
      content: { "application/json": { schema: notFoundError } },
    },
    "409": {
      description: "Role is assigned to members or pending invites",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizerRole.inUse),
        },
      },
    },
  },
});
