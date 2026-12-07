import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  editionIdParamSchema,
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../../utils/date.util.ts";
import { GAME_STATUS_VALUES } from "./lib/games.rules.ts";

export { editionIdParamSchema };

export const jalaliDateSchema = z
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
    "Game date must be a valid Jalali date in YYYY/MM/DD format.",
  )
  .openapi({
    example: "1405/08/16",
    description: "Jalali date in YYYY/MM/DD format",
  });

export const gameIdParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  gameId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const gamesListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(GAME_STATUS_VALUES).optional(),
  stage: z.enum(["GROUP", "BRACKET"]).optional().openapi({ example: "BRACKET" }),
  groupId: z.coerce.number().int().positive().optional().openapi({ example: 3 }),
  bracketSeriesId: z.coerce.number().int().positive().optional().openapi({ example: 4 }),
  leagueTeamId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 11 }),
  search: optionalSearchSchema.openapi({ example: "عقاب", description: "Team name contains (home or away)" }),
  dateFrom: jalaliDateSchema.optional(),
  dateTo: jalaliDateSchema.optional(),
});

export default {
  editionIdParamSchema,
  gameIdParamSchema,
  gamesListQuerySchema,
};
