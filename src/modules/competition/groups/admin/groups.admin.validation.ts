import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { paginationQuerySchema } from "../../../../shared/schemas.validation.ts";
import { normalizePersianText } from "../../../../utils/persian.util.ts";
import { editionIdParamSchema } from "../../../leagues/editions/league-editions.validation.ts";

export { editionIdParamSchema };


const groupNameField = z
  .string({ required_error: messages.error.group.nameRequired })
  .transform((value) => normalizePersianText(value))
  .refine((value) => value.length >= 2, {
    message: messages.error.group.nameRequired,
  })
  .refine((value) => value.length <= 100, {
    message: messages.error.group.nameTooLong,
  })
  .openapi({ example: "گروه الف" });

const qualifiersField = z
  .number()
  .int()
  .min(1)
  .max(64)
  .nullable()
  .optional()
  .openapi({ example: 2 });

export const groupParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  groupId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const groupTeamParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  groupId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  leagueTeamId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const createGroupSchema = z
  .object({
    name: groupNameField,
    qualifiersOverride: qualifiersField,
  })
  .strict();

export const updateGroupSchema = z
  .object({
    name: groupNameField.optional(),
    qualifiersOverride: qualifiersField,
  })
  .strict()
  .refine((data) => data.name !== undefined || data.qualifiersOverride !== undefined, {
    message: messages.error.group.updateFieldRequired,
  });

export const unassignedTeamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "عقاب" }),
});

export default {
  editionIdParamSchema,
  groupParamSchema,
  groupTeamParamSchema,
  createGroupSchema,
  updateGroupSchema,
  unassignedTeamsQuerySchema,
};
