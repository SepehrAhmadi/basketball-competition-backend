import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { ORGANIZER_PERMISSION_CODES } from "../../../shared/permissions/organizer.permissions.ts";
import { optionalSearchSchema } from "../../../shared/schemas.validation.ts";
import { normalizePersianText } from "../../../utils/persian.util.ts";

export const organizerPermissionSchema = z.enum(ORGANIZER_PERMISSION_CODES);

const roleNameSchema = z
  .string({ required_error: messages.error.organizerRole.nameRequired })
  .transform((v) => normalizePersianText(v))
  .refine((v) => v.length >= 1, {
    message: messages.error.organizerRole.nameRequired,
  })
  .refine((v) => v.length <= 100, {
    message: messages.error.organizerRole.nameTooLong,
  });

const roleDescriptionSchema = z
  .string()
  .max(500)
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    const normalized = normalizePersianText(v);
    return normalized.length ? normalized : null;
  });

const permissionsArraySchema = z
  .array(organizerPermissionSchema)
  .min(1, messages.error.organizerRole.permissionsRequired)
  .transform((perms) => [...new Set(perms)]);

export const listOrganizerRolesQuerySchema = z.object({
  search: optionalSearchSchema,
});

export const createOrganizerRoleSchema = z
  .object({
    name: roleNameSchema,
    description: roleDescriptionSchema,
    permissions: permissionsArraySchema,
  })
  .openapi("CreateOrganizerRoleRequest");

export const updateOrganizerRoleSchema = z
  .object({
    name: roleNameSchema.optional(),
    description: roleDescriptionSchema,
    permissions: permissionsArraySchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.permissions !== undefined,
    { message: messages.error.organizerRole.updateFieldRequired },
  )
  .openapi("UpdateOrganizerRoleRequest");

export default {
  listOrganizerRolesQuerySchema,
  createOrganizerRoleSchema,
  updateOrganizerRoleSchema,
};
