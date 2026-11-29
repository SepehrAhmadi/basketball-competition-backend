import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { idField } from "../../../shared/schemas.validation.ts";


export const seriesIdParamSchema = z.object({
  seriesId: idField(1),
});
