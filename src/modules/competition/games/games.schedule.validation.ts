import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/schemas.validation.ts";

export const scheduleQuerySchema = paginationQuerySchema.extend({
  tab: z.enum(["upcoming", "results"]).default("upcoming"),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
});

export type ScheduleQuery = z.infer<typeof scheduleQuerySchema>;

export default { scheduleQuerySchema };
