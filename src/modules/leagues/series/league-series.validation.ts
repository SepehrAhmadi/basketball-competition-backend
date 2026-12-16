import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";

export const publicSeriesListQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "برتر",
    description:
      "Series name contains. Arabic ي/ك are normalized to Persian ی/ک.",
  }),
  ageCategoryId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  status: z
    .enum(["REGISTRATION", "ACTIVE", "FINISHED", "NOT_HELD"])
    .optional()
    .openapi({
      example: "ACTIVE",
      description:
        "Filter series by their visible edition status in the latest active season (or NOT_HELD when absent).",
    }),
});

export const mySeriesListQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(["PENDING_APPROVAL", "REGISTRATION", "ACTIVE", "FINISHED"])
    .optional(),
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  search: optionalSearchSchema,
});

export const seriesIdParamSchema = z.object({
  seriesId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export default {
  publicSeriesListQuerySchema,
  mySeriesListQuerySchema,
  seriesIdParamSchema,
};
