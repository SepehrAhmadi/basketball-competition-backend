import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../../shared/schemas.validation.ts";
import { messages } from "../../../../language/message.ts";
import { normalizePersianText } from "../../../../utils/persian.util.ts";

export { seriesIdParamSchema } from "../league-series.validation.ts";

const idField = (example: number) =>
  z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example });

const seriesNameField = z
  .string({ required_error: messages.error.leagueSeries.nameRequired })
  .trim()
  .transform((v) => normalizePersianText(v))
  .refine((v) => v.length >= 2, {
    message: messages.error.leagueSeries.nameRequired,
  })
  .refine((v) => v.length <= 100, {
    message: messages.error.leagueSeries.nameRequired,
  })
  .openapi({ example: "ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â³ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚ÂªÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â±ÃƒÆ’Ã…Â¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â " });

export const adminLeagueSeriesListQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â³ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚ÂªÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â±ÃƒÆ’Ã…Â¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ",
    description:
      "League series name contains. Trimmed, with Arabic ÃƒÆ’Ã¢â€žÂ¢Ãƒâ€¦Ã‚Â /ÃƒÆ’Ã¢â€žÂ¢Ãƒâ€ Ã¢â‚¬â„¢ mapped to Persian ÃƒÆ’Ã¢â‚¬ÂºÃƒâ€¦Ã¢â‚¬â„¢/ÃƒÆ’Ã…Â¡Ãƒâ€šÃ‚Â©.",
  }),
  ageCategoryId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
});

export const createLeagueSeriesSchema = z
  .object({
    name: seriesNameField,
    ageCategoryId: idField(1),
  })
  .strict();

export const updateLeagueSeriesSchema = z
  .object({
    name: seriesNameField,
  })
  .strict();

export default {
  adminLeagueSeriesListQuerySchema,
  createLeagueSeriesSchema,
  updateLeagueSeriesSchema,
};
