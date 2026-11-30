import "../../../swagger/zod-extend.ts";
import { z } from "zod";


export const seriesIdParamSchema = z.object({
  seriesId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});
