import "../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../shared/schemas.validation.ts";
import {
  PUBLIC_PLAYER_LEADER_METRICS,
  PUBLIC_TEAM_LEADER_METRICS,
} from "./lib/reports.types.ts";

export const publicReportScopeQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
});

export const publicPlayerLeadersQuerySchema = paginationQuerySchema
  .merge(publicReportScopeQuerySchema)
  .extend({
    metric: z.enum(PUBLIC_PLAYER_LEADER_METRICS).default("eff"),
    minGames: z.coerce.number().int().min(1).default(1),
    minAttempts: z.coerce.number().int().min(0).optional(),
    search: optionalSearchSchema,
  });

export const publicTeamLeadersQuerySchema = paginationQuerySchema
  .merge(publicReportScopeQuerySchema)
  .extend({
    metric: z.enum(PUBLIC_TEAM_LEADER_METRICS).default("winPct"),
    minGames: z.coerce.number().int().min(1).default(1),
    search: optionalSearchSchema,
  });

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
