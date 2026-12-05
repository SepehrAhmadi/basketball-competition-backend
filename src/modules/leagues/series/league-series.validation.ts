import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/schemas.validation.ts";

export const mySeriesListQuerySchema = paginationQuerySchema.extend({});

export const seriesIdParamSchema = z.object({
  seriesId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});
