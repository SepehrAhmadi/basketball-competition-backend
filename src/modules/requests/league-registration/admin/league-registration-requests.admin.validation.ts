import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../../shared/schemas.validation.ts";
import {
  LEAGUE_REGISTRATION_DIRECTION_VALUES,
  LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES,
} from "../lib/league-registration-request.rules.ts";
import { registrationRequestIdParamSchema } from "../league-registration-requests.validation.ts";

export { registrationRequestIdParamSchema };

export const adminRegistrationRequestsQuerySchema = paginationQuerySchema.extend({
  direction: z.enum(LEAGUE_REGISTRATION_DIRECTION_VALUES).optional(),
  status: z.enum(LEAGUE_REGISTRATION_REQUEST_STATUS_VALUES).optional(),
  editionId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  seriesId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  seasonId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  organizationId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
  search: optionalSearchSchema.openapi({
    example: "عقاب",
    description: "Team, organization, or series name contains.",
  }),
});

export const rejectLeagueRegistrationRequestSchema = z
  .object({
    responseNote: z
      .string()
      .trim()
      .max(500)
      .optional()
      .openapi({ example: "تعداد بازیکنان واجد شرایط سنی کافی نیست." }),
  })
  .strict();

export default {
  registrationRequestIdParamSchema,
  adminRegistrationRequestsQuerySchema,
  rejectLeagueRegistrationRequestSchema,
};
