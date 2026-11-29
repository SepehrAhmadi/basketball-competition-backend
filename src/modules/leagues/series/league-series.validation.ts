import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";
import { messages } from "../../../language/message.ts";
import { normalizePersianText } from "../../../utils/persian.util.ts";

const idField = (example: number) =>
  z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example });

export const seriesIdParamSchema = z.object({
  seriesId: idField(1),
});
