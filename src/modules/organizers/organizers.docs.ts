import { z } from "zod";
import { messages } from "../../language/message.ts";
import { registry } from "../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../shared/schemas.validation.ts";
import {
  checkSlugQuerySchema,
  organizerEntityKindSchema,
  organizerTypeSchema,
} from "./organizers.validation.ts";

const organizerVerificationBadgeSchema = z.enum([
  "NONE",
  "VERIFIED",
  "OFFICIAL",
]);
const organizerStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
const organizerMemberStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);

const imageBinaryField = (description: string) =>
  z.string().openapi({
    description,
    type: "string",
    format: "binary",
  });

const removeMediaDocField = (label: string) =>
  z
    .boolean()
    .optional()
    .openapi({
      example: false,
      description: `Send "true" (multipart text field) to remove the existing ${label} when no new ${label} file is provided. A newly uploaded ${label} takes precedence.`,
    });

const createOrganizerRequestSchema = z
  .object({
    name: z.string().openapi({ example: "Tehran Basketball Board" }),
    slug: z.string().openapi({ example: "tehran-basketball" }),
    organizerType: organizerTypeSchema.openapi({ example: "REGIONAL_BOARD" }),
    entityKind: organizerEntityKindSchema
      .optional()
      .openapi({ example: "LEGAL_ENTITY" }),
    description: z
      .string()
      .optional()
      .openapi({ example: "Official regional basketball competition organizer" }),
    province: z.string().optional().openapi({ example: "Tehran" }),
    city: z.string().optional().openapi({ example: "Tehran" }),
    phone: z.string().optional().openapi({ example: "02188001122" }),
    email: z.string().email().optional().openapi({ example: "info@tehran-basket.ir" }),
    website: z.string().optional().openapi({ example: "https://tehran-basket.ir" }),
    logo: imageBinaryField("Organizer logo image (PNG/JPEG/WEBP, max 2MB)").optional(),
    banner: imageBinaryField("Organizer banner image (PNG/JPEG/WEBP, max 5MB)").optional(),
    removeLogo: removeMediaDocField("logo"),
    removeBanner: removeMediaDocField("banner"),
  })
  .openapi("CreateOrganizerRequest");

const updateOrganizerProfileRequestSchema = z
  .object({
    name: z.string().optional().openapi({ example: "Tehran Basketball Board" }),
    slug: z
      .string()
      .optional()
      .openapi({
        example: "tehran-basketball",
        description:
          "Only editable while verificationBadge is NONE. Locked once verified.",
      }),
    organizerType: organizerTypeSchema
      .optional()
      .openapi({ example: "REGIONAL_BOARD" }),
    entityKind: organizerEntityKindSchema
      .optional()
      .openapi({ example: "LEGAL_ENTITY" }),
    description: z.string().optional(),
    province: z.string().optional(),
    city: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().optional().openapi({ example: "info@tehran-basket.ir" }),
    website: z.string().optional().openapi({ example: "https://tehran-basket.ir" }),
    logo: imageBinaryField("Organizer logo image (PNG/JPEG/WEBP, max 2MB)").optional(),
    banner: imageBinaryField("Organizer banner image (PNG/JPEG/WEBP, max 5MB)").optional(),
    removeLogo: removeMediaDocField("logo"),
    removeBanner: removeMediaDocField("banner"),
  })
  .openapi("UpdateOrganizerProfileRequest");

const organizerBaseSchema = z.object({
  id: z.number().openapi({ example: 1 }),
  name: z.string().openapi({ example: "Tehran Basketball Board" }),
  slug: z.string().openapi({ example: "tehran-basketball" }),
  organizerType: organizerTypeSchema.openapi({ example: "REGIONAL_BOARD" }),
  entityKind: organizerEntityKindSchema.openapi({ example: "LEGAL_ENTITY" }),
  description: z.string().nullable(),
  logoUrl: z.string().nullable().openapi({ example: "/uploads/organizers/logo-1.png" }),
  bannerUrl: z.string().nullable().openapi({ example: "/uploads/organizers/banner-1.png" }),
  province: z.string().nullable().openapi({ example: "Tehran" }),
  city: z.string().nullable().openapi({ example: "Tehran" }),
  phone: z.string().nullable().openapi({ example: "02188001122" }),
  email: z.string().nullable().openapi({ example: "info@tehran-basket.ir" }),
  website: z.string().nullable().openapi({ example: "https://tehran-basket.ir" }),
  verificationBadge: organizerVerificationBadgeSchema.openapi({ example: "NONE" }),
  autoApproveLeagues: z.boolean().openapi({ example: false }),
  status: organizerStatusSchema.openapi({ example: "ACTIVE" }),
  createdByUserId: z.number().nullable().openapi({ example: 1 }),
  createdAt: z.date(),
  updatedAt: z.date(),
});

const organizerRoleSummarySchema = z.object({
  id: z.number().openapi({ example: 1 }),
  name: z.string().openapi({ example: "مدیر لیگ" }),
});

const organizerWorkspaceItemSchema = organizerBaseSchema
  .extend({
    membership: z.object({
      id: z.number().openapi({ example: 1 }),
      isOwner: z.boolean().openapi({ example: true }),
      status: organizerMemberStatusSchema.openapi({ example: "ACTIVE" }),
      roles: z.array(organizerRoleSummarySchema),
      permissions: z.array(z.string()),
      createdAt: z.date(),
    }),
  })
  .openapi("OrganizerWorkspaceItem");

const organizerProfileResponseSchema = organizerBaseSchema
  .extend({
    membership: z.object({
      id: z.number().openapi({ example: 1 }),
      isOwner: z.boolean().openapi({ example: true }),
      status: organizerMemberStatusSchema.optional().openapi({ example: "ACTIVE" }),
      roles: z.array(organizerRoleSummarySchema),
      permissions: z.array(z.string()),
    }),
  })
  .openapi("OrganizerProfileResponse");

const checkSlugResponseSchema = z
  .object({
    slug: z.string().openapi({ example: "tehran-basketball" }),
    available: z.boolean().openapi({ example: true }),
    reason: z
      .enum(["INVALID_FORMAT", "RESERVED", "TAKEN"])
      .nullable()
      .openapi({ example: null }),
  })
  .openapi("CheckOrganizerSlugResponse");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");

registry.registerPath({
  method: "post",
  path: "/organizers",
  tags: ["Organizers"],
  summary: "Create a new organizer workspace",
  description:
    "Creates an Organizer tenant, assigns the authenticated user as its active OWNER, and seeds the 4 default editable RBAC roles in a single transaction. Accepts multipart/form-data with optional `logo` (max 2MB) and `banner` (max 5MB) images.",
  request: {
    body: {
      content: { "multipart/form-data": { schema: createOrganizerRequestSchema } },
    },
  },
  responses: {
    "201": {
      description: "Organizer created",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerProfileResponseSchema, {
            statusCode: 201,
            messageExample: messages.success.organizer.created,
          }),
        },
      },
    },
    "400": {
      description: "Validation error or owned organizer limit reached",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizer.slugInvalid),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "User account is not active",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizer.userNotActive),
        },
      },
    },
    "409": {
      description: "Slug already in use",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizer.slugInUse),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizers/mine",
  tags: ["Organizers"],
  summary: "List organizer workspaces for the authenticated user",
  description:
    "Returns all organizer workspaces where the authenticated user has an ACTIVE membership, sorted with owned workspaces first. Used to populate the Workspace Switcher.",
  responses: {
    "200": {
      description: "User organizer workspaces",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.object({ items: z.array(organizerWorkspaceItemSchema) }),
            { messageExample: messages.success.organizer.myList },
          ),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizers/check-slug",
  tags: ["Organizers"],
  summary: "Check organizer slug availability",
  description:
    "Validates slug format, reserved words, and uniqueness before submitting the organizer creation or profile update form.",
  request: {
    query: checkSlugQuerySchema,
  },
  responses: {
    "200": {
      description: "Slug availability status",
      content: {
        "application/json": {
          schema: successResponseSchema(checkSlugResponseSchema, {
            messageExample: messages.success.organizer.slugChecked,
          }),
        },
      },
    },
    "400": {
      description: "Missing or invalid query parameter",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, `slug: ${messages.error.organizer.slugRequired}`),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/profile",
  tags: ["Organizers"],
  summary: "Get active organizer profile",
  description:
    "Returns the full profile and current user membership details for the active organizer workspace specified by the `X-Organizer-Id` header.",
  request: {
    headers: organizerIdHeaderSchema,
  },
  responses: {
    "200": {
      description: "Organizer profile",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerProfileResponseSchema, {
            messageExample: messages.success.organizer.found,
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
      description: "Not an active member or organizer is suspended",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizer.notMember),
        },
      },
    },
    "404": {
      description: "Organizer not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizer.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/profile",
  tags: ["Organizers"],
  summary: "Update active organizer profile",
  description:
    "Partial update for the active organizer workspace identified by `X-Organizer-Id`. Requires `organizer.settings.update` permission (or OWNER). Sensitive platform-managed fields (`status`, `verificationBadge`, `autoApproveLeagues`, `logoUrl`, `bannerUrl`, `createdByUserId`) are ignored. `slug` is locked once `verificationBadge` is no longer `NONE`. Accepts multipart/form-data with optional `logo` (max 2MB), `banner` (max 5MB), `removeLogo`, and `removeBanner`.",
  request: {
    headers: organizerIdHeaderSchema,
    body: {
      content: {
        "multipart/form-data": { schema: updateOrganizerProfileRequestSchema },
      },
    },
  },
  responses: {
    "200": {
      description: "Organizer profile updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerProfileResponseSchema, {
            messageExample: messages.success.organizer.updated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error or invalid X-Organizer-Id header",
      content: {
        "application/json": {
          schema: errorResponseSchema(400, messages.error.organizer.invalidWebsite),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Not owner, suspended, or slug locked after verification",
      content: {
        "application/json": {
          schema: errorResponseSchema(403, messages.error.organizer.ownerRequired),
        },
      },
    },
    "404": {
      description: "Organizer not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organizer.notFound),
        },
      },
    },
    "409": {
      description: "Slug already in use",
      content: {
        "application/json": {
          schema: errorResponseSchema(409, messages.error.organizer.slugInUse),
        },
      },
    },
  },
});
