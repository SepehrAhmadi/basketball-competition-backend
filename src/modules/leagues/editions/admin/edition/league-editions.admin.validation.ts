import "../../../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../../../../utils/date.util.ts";
import { LEAGUE_STATUS_VALUES } from "../../lib/league-edition.rules.ts";
import { editionIdParamSchema } from "../../league-editions.validation.ts";

export { editionIdParamSchema };

const idField = (example: number) =>
  z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example });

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
  .openapi({ example: "ØªÙˆØ¶ÛŒØ­Ø§Øª Ø¯ÙˆØ±Ù‡â€ŒÛŒ Ù„ÛŒÚ¯" });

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
    example: "Ø¨Ø±ØªØ±",
    description:
      "Series name contains. Trimmed, with Arabic ÙŠ/Ùƒ mapped to Persian ÛŒ/Ú©.",
  }),
});

export const createLeagueEditionSchema = z
  .object({
    seriesId: idField(1),
    seasonId: idField(1),
    startDate: nullableJalaliDate,
    endDate: nullableJalaliDate,
    rosterDeadline: nullableJalaliDate,
    description: descriptionField,
  })
  .strict();

export const updateLeagueEditionSchema = z
  .object({
    startDate: nullableJalaliDate,
    endDate: nullableJalaliDate,
    rosterDeadline: nullableJalaliDate,
    description: descriptionField,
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
