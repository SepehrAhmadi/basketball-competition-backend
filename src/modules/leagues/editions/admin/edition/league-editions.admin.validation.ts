import "../../../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  editionIdParamSchema,
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../../../../utils/date.util.ts";
import {
  LEAGUE_REGISTRATION_MODE_VALUES,
  LEAGUE_STATUS_VALUES,
} from "../../lib/league-edition.rules.ts";

export { editionIdParamSchema };


const jalaliDateSchema = z
  .string()
  .refine(
    (value) => {
      try {
        jalaliToGregorian(value);
        return true;
      } catch {
        return false;
      }
    },
    "League date must be a valid Jalali date in YYYY/MM/DD format.",
  )
  .openapi({
    example: "1404/06/01",
    description: "Jalali date in YYYY/MM/DD format",
  });

const nullableJalaliDate = jalaliDateSchema.nullable().optional();

const descriptionField = z
  .string()
  .max(5000)
  .nullable()
  .optional()
  .openapi({ example: "توضیحات دوره‌ی لیگ" });

export const adminLeagueEditionListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(LEAGUE_STATUS_VALUES).optional(),
  seasonId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  seriesId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  ageCategoryId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
  search: optionalSearchSchema.openapi({
    example: "برتر",
    description:
      "Series name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
});

const maxTeamsField = z.coerce
  .number({ invalid_type_error: "The value must be a number" })
  .int()
  .min(2)
  .nullable()
  .optional()
  .openapi({ example: 16, description: "Optional max teams limit (>= 2)" });

const minPlayersField = z.coerce
  .number({ invalid_type_error: "The value must be a number" })
  .int()
  .min(1)
  .nullable()
  .optional()
  .openapi({ example: 5, description: "Optional minimum players per team (>= 1)" });

const maxPlayersField = z.coerce
  .number({ invalid_type_error: "The value must be a number" })
  .int()
  .min(1)
  .nullable()
  .optional()
  .openapi({ example: 12, description: "Optional maximum players per team (>= 1)" });

const registrationModeField = z
  .enum(LEAGUE_REGISTRATION_MODE_VALUES)
  .optional()
  .openapi({ example: "APPROVAL_REQUIRED" });

export const createLeagueEditionSchema = z
  .object({
    seriesId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
    seasonId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
    startDate: nullableJalaliDate,
    endDate: nullableJalaliDate,
    rosterDeadline: nullableJalaliDate,
    description: descriptionField,
    maxTeams: maxTeamsField,
    registrationMode: registrationModeField,
    minPlayersPerTeam: minPlayersField,
    maxPlayersPerTeam: maxPlayersField,
  })
  .strict();

export const updateLeagueEditionSchema = z
  .object({
    startDate: nullableJalaliDate,
    endDate: nullableJalaliDate,
    rosterDeadline: nullableJalaliDate,
    description: descriptionField,
    maxTeams: maxTeamsField,
    registrationMode: registrationModeField,
    minPlayersPerTeam: minPlayersField,
    maxPlayersPerTeam: maxPlayersField,
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });

export const updateLeagueEditionStatusSchema = z
  .object({
    status: z.enum(LEAGUE_STATUS_VALUES),
  })
  .strict();

export default {
  editionIdParamSchema,
  adminLeagueEditionListQuerySchema,
  createLeagueEditionSchema,
  updateLeagueEditionSchema,
  updateLeagueEditionStatusSchema,
};
