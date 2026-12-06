import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../../shared/schemas.validation.ts";
import { messages } from "../../../../language/message.ts";
import { normalizePersianText } from "../../../../utils/persian.util.ts";

export { seriesIdParamSchema } from "../league-series.validation.ts";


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
  .openapi({ example: "ستارگان" });

export const adminLeagueSeriesListQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "ستارگان",
    description:
      "League series name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
  ageCategoryId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
  status: z
    .enum(["ACTIVE", "INACTIVE"])
    .optional()
    .openapi({ example: "ACTIVE" }),
});

const removeLogoField = z
  .preprocess((value) => {
    if (value === undefined) return undefined;
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }, z.boolean())
  .optional()
  .openapi({
    example: false,
    description:
      "Set to \"true\" to remove the existing logo when no new logo file is provided. A newly uploaded logo takes precedence.",
  });

export const createLeagueSeriesSchema = z
  .object({
    name: seriesNameField,
    ageCategoryId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
  })
  .strict();

export const updateLeagueSeriesSchema = z
  .object({
    name: seriesNameField,
    removeLogo: removeLogoField,
  })
  .strict();

export const updateLeagueSeriesStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .strict();

export default {
  adminLeagueSeriesListQuerySchema,
  createLeagueSeriesSchema,
  updateLeagueSeriesSchema,
  updateLeagueSeriesStatusSchema,
};
