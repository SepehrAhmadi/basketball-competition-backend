import "../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../shared/schemas.validation.ts";

export const directoryQuerySchema = paginationQuerySchema.extend({
  q: optionalSearchSchema,
  type: z.enum(["all", "organization", "team"]).optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
});

export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;

export default { directoryQuerySchema };
