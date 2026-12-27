import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { editionIdParamSchema } from "../../../shared/schemas.validation.ts";

export { editionIdParamSchema };

export const registrationRequestIdParamSchema = z.object({
  requestId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const editionRegistrationRequestParamSchema = editionIdParamSchema.extend({
  requestId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const createLeagueRegistrationRequestSchema = z
  .object({
    teamId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
    note: z
      .string()
      .trim()
      .max(500)
      .optional()
      .openapi({ example: "تیم آماده حضور در مسابقات است." }),
  })
  .strict();

export const rejectLeagueInviteSchema = z
  .object({
    responseNote: z
      .string()
      .trim()
      .max(500)
      .optional()
      .openapi({ example: "در حال حاضر امکان شرکت در این دوره را نداریم." }),
  })
  .strict();

export default {
  editionIdParamSchema,
  registrationRequestIdParamSchema,
  editionRegistrationRequestParamSchema,
  createLeagueRegistrationRequestSchema,
  rejectLeagueInviteSchema,
};
