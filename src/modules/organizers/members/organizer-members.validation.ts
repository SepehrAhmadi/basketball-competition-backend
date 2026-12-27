import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../language/message.ts";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";

export const organizerMemberStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);

export const listOrganizerMembersQuerySchema = paginationQuerySchema.extend({
  status: organizerMemberStatusSchema.optional(),
  roleId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional(),
  search: optionalSearchSchema,
});

export const replaceMemberRolesSchema = z
  .object({
    roleIds: z
      .array(
        z.coerce
          .number({ invalid_type_error: "The value must be a number" })
          .int()
          .positive(),
      )
      .min(1, messages.error.organizerMember.rolesRequired)
      .transform((ids) => [...new Set(ids)]),
  })
  .openapi("ReplaceOrganizerMemberRolesRequest");

export const updateMemberStatusSchema = z
  .object({
    status: organizerMemberStatusSchema,
  })
  .openapi("UpdateOrganizerMemberStatusRequest");

export const transferOwnershipSchema = z
  .object({
    previousOwnerRoleIds: z
      .array(
        z.coerce
          .number({ invalid_type_error: "The value must be a number" })
          .int()
          .positive(),
      )
      .transform((ids) => [...new Set(ids)])
      .optional(),
  })
  .openapi("TransferOrganizerOwnershipRequest");

export default {
  listOrganizerMembersQuerySchema,
  replaceMemberRolesSchema,
  updateMemberStatusSchema,
  transferOwnershipSchema,
};
