import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/schemas.validation.ts";

export const publicTeamScopeQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
});

export const publicTeamGamesQuerySchema = paginationQuerySchema.merge(
  publicTeamScopeQuerySchema,
).extend({
  tab: z.enum(["all", "upcoming", "results"]).default("all"),
});

export const publicTeamRosterQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
});

export type PublicTeamScopeQuery = z.infer<typeof publicTeamScopeQuerySchema>;
export type PublicTeamGamesQuery = z.infer<typeof publicTeamGamesQuerySchema>;
export type PublicTeamRosterQuery = z.infer<typeof publicTeamRosterQuerySchema>;

export default {
  publicTeamScopeQuerySchema,
  publicTeamGamesQuerySchema,
  publicTeamRosterQuerySchema,
};
