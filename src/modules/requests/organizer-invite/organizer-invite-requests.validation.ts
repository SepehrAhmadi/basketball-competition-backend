import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";
import { normalizePersianText } from "../../../utils/persian.util.ts";
import {
  isValidIranPhone,
  normalizeIranPhone,
} from "../../../utils/phone.util.ts";

export const organizerInviteStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
]);

export const inviteRequestIdParamSchema = z.object({
  requestId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

const optionalNoteSchema = z
  .string()
  .max(500)
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    const normalized = normalizePersianText(v);
    return normalized.length ? normalized : undefined;
  });

export const createOrganizerInviteSchema = z
  .object({
    phone: z
      .string({ required_error: messages.error.auth.phoneRequired })
      .transform((v) => normalizeIranPhone(v))
      .refine((v) => isValidIranPhone(v), {
        message: messages.error.auth.phoneInvalid,
      })
      .openapi({ example: "09123456789" }),
    roleIds: z
      .array(
        z.coerce
          .number({ invalid_type_error: "The value must be a number" })
          .int()
          .positive(),
      )
      .min(1, messages.error.organizerMember.rolesRequired)
      .transform((ids) => [...new Set(ids)])
      .openapi({ example: [1, 2] }),
    note: optionalNoteSchema,
  })
  .openapi("CreateOrganizerMemberInviteRequest");

export const listOrganizerInvitesQuerySchema = paginationQuerySchema.extend({
  status: organizerInviteStatusSchema.optional(),
  search: optionalSearchSchema,
});

export const rejectOrganizerInviteSchema = z
  .object({
    responseNote: optionalNoteSchema,
  })
  .openapi("RejectOrganizerMemberInviteRequest");

export default {
  inviteRequestIdParamSchema,
  createOrganizerInviteSchema,
  listOrganizerInvitesQuerySchema,
  rejectOrganizerInviteSchema,
};
