import "../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../language/message.ts";
import { optionalSearchSchema } from "../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../utils/date.util.ts";
import { jalaliDateSchema } from "../competition/games/games.validation.ts";

export const homeQuerySchema = z
  .object({
    organizerId: z.coerce.number().int().positive().optional(),
    province: optionalSearchSchema,
    city: optionalSearchSchema,
    seasonId: z.coerce.number().int().positive().optional(),
    dateFrom: jalaliDateSchema.optional(),
    dateTo: jalaliDateSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.seasonId !== undefined && data.organizerId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["seasonId"],
        message: messages.error.reports.seasonRequiresOrganizer,
      });
    }
    if (
      data.dateFrom &&
      data.dateTo &&
      jalaliToGregorian(data.dateFrom) > jalaliToGregorian(data.dateTo)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateTo"],
        message: messages.error.reports.dateRangeInvalid,
      });
    }
  });

export type HomeQuery = z.infer<typeof homeQuerySchema>;

export default {
  homeQuerySchema,
};
