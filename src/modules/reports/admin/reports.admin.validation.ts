import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";
import { jalaliDateSchema } from "../../competition/games/games.validation.ts";
import {
  ADMIN_ORG_SORT_FIELDS,
  ADMIN_PLAYER_SORT_FIELDS,
  ADMIN_TEAM_SORT_FIELDS,
} from "../lib/reports.types.ts";

export const adminScopeQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
  organizationId: z.coerce.number().int().positive().optional(),
  teamId: z.coerce.number().int().positive().optional(),
  dateFrom: jalaliDateSchema.optional(),
  dateTo: jalaliDateSchema.optional(),
});

export const adminPlayersReportQuerySchema = paginationQuerySchema
  .merge(adminScopeQuerySchema)
  .extend({
    minGames: z.coerce.number().int().min(1).default(1),
    search: optionalSearchSchema,
    mode: z.enum(["perGame", "total"]).default("perGame"),
    sortBy: z.enum(ADMIN_PLAYER_SORT_FIELDS).default("eff"),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
  });

export const adminPlayerGameLogParamSchema = z.object({
  userId: z.coerce.number().int().positive().openapi({ example: 1 }),
});

export const adminPlayerGameLogQuerySchema = paginationQuerySchema.merge(
  adminScopeQuerySchema,
);

export const adminTeamsReportQuerySchema = paginationQuerySchema
  .merge(adminScopeQuerySchema)
  .extend({
    minGames: z.coerce.number().int().min(1).default(1),
    search: optionalSearchSchema,
    mode: z.enum(["perGame", "total"]).default("perGame"),
    sortBy: z.enum(ADMIN_TEAM_SORT_FIELDS).default("winPct"),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
  });

export const adminTeamDetailParamSchema = z.object({
  teamId: z.coerce.number().int().positive().openapi({ example: 1 }),
});

export const adminTeamDetailQuerySchema = adminScopeQuerySchema;

export const adminCompetitionsReportQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
  dateFrom: jalaliDateSchema.optional(),
  dateTo: jalaliDateSchema.optional(),
});

export const adminOrganizationsReportQuerySchema = paginationQuerySchema
  .extend({
    seasonId: z.coerce.number().int().positive().optional(),
    ageCategoryId: z.coerce.number().int().positive().optional(),
    seriesId: z.coerce.number().int().positive().optional(),
    editionId: z.coerce.number().int().positive().optional(),
    organizationId: z.coerce.number().int().positive().optional(),
    dateFrom: jalaliDateSchema.optional(),
    dateTo: jalaliDateSchema.optional(),
    search: optionalSearchSchema,
    sortBy: z.enum(ADMIN_ORG_SORT_FIELDS).default("winPct"),
    sortDir: z.enum(["asc", "desc"]).default("desc"),
  });

export const adminAuditReportQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
  dateFrom: jalaliDateSchema.optional(),
  dateTo: jalaliDateSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type AdminPlayersReportQuery = z.infer<
  typeof adminPlayersReportQuerySchema
>;
export type AdminPlayerGameLogQuery = z.infer<
  typeof adminPlayerGameLogQuerySchema
>;
export type AdminTeamsReportQuery = z.infer<typeof adminTeamsReportQuerySchema>;
export type AdminTeamDetailQuery = z.infer<typeof adminTeamDetailQuerySchema>;
export type AdminCompetitionsReportQuery = z.infer<
  typeof adminCompetitionsReportQuerySchema
>;
export type AdminOrganizationsReportQuery = z.infer<
  typeof adminOrganizationsReportQuerySchema
>;
export type AdminAuditReportQuery = z.infer<typeof adminAuditReportQuerySchema>;

export default {
  adminPlayersReportQuerySchema,
  adminPlayerGameLogParamSchema,
  adminPlayerGameLogQuerySchema,
  adminTeamsReportQuerySchema,
  adminTeamDetailParamSchema,
  adminTeamDetailQuerySchema,
  adminCompetitionsReportQuerySchema,
  adminOrganizationsReportQuerySchema,
  adminAuditReportQuerySchema,
};
