import "../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../language/message.ts";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../utils/date.util.ts";
import { jalaliDateSchema } from "../competition/games/games.validation.ts";
import {
  PUBLIC_PLAYER_LEADER_METRICS,
  PUBLIC_TEAM_LEADER_METRICS,
} from "./lib/reports.types.ts";

export const publicReportScopeFields = z.object({
  organizerId: z.coerce.number().int().positive().optional(),
  province: optionalSearchSchema,
  city: optionalSearchSchema,
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
  dateFrom: jalaliDateSchema.optional(),
  dateTo: jalaliDateSchema.optional(),
});

export function validatePublicReportScope(
  data: {
    organizerId?: number;
    seasonId?: number;
    dateFrom?: string;
    dateTo?: string;
  },
  ctx: z.RefinementCtx,
): void {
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
}

export const publicReportScopeQuerySchema = publicReportScopeFields.superRefine(
  validatePublicReportScope,
);

export const publicPlayerLeadersQuerySchema = paginationQuerySchema
  .merge(publicReportScopeFields)
  .extend({
    metric: z.enum(PUBLIC_PLAYER_LEADER_METRICS).default("eff"),
    minGames: z.coerce.number().int().min(1).default(1),
    minAttempts: z.coerce.number().int().min(0).optional(),
    search: optionalSearchSchema,
  })
  .superRefine(validatePublicReportScope);

export const publicTeamLeadersQuerySchema = paginationQuerySchema
  .merge(publicReportScopeFields)
  .extend({
    metric: z.enum(PUBLIC_TEAM_LEADER_METRICS).default("winPct"),
    minGames: z.coerce.number().int().min(1).default(1),
    search: optionalSearchSchema,
  })
  .superRefine(validatePublicReportScope);

export const publicRecordsQuerySchema = publicReportScopeQuerySchema;

export type PublicPlayerLeadersQuery = z.infer<
  typeof publicPlayerLeadersQuerySchema
>;
export type PublicTeamLeadersQuery = z.infer<
  typeof publicTeamLeadersQuerySchema
>;
export type PublicRecordsQuery = z.infer<typeof publicRecordsQuerySchema>;

export default {
  publicPlayerLeadersQuerySchema,
  publicTeamLeadersQuerySchema,
  publicRecordsQuerySchema,
};
