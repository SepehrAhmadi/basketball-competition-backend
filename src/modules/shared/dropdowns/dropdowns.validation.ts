// Must run before any schema below calls .openapi().
import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { optionalSearchSchema, paginationQuerySchema } from "../../../shared/schemas.validation.ts";
import { LEAGUE_STATUS_VALUES } from "../../leagues/editions/lib/league-edition.rules.ts";

export const dropdownSearchQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "Titans" }),
});

export const teamsDropdownQuerySchema = dropdownSearchQuerySchema.extend({
  organizationId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
});

export const usersDropdownQuerySchema = dropdownSearchQuerySchema.extend({
  role: z
    .enum(["COACH", "PLAYER", "REFEREE"])
    .optional()
    .openapi({
      example: "COACH",
      description: "Filter by domain role. Omit to return users with any role.",
    }),
  ageCategoryId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  seasonId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  teamId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  onlyEligible: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional()
    .openapi({
      example: "false",
      description:
        "When true and ageCategoryId+seasonId have a cutoff, only return users eligible for that age cutoff.",
    }),
});

export const adminLeagueEditionDropdownQuerySchema = dropdownSearchQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "برتر",
    description:
      "Series name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
  seasonId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 })
    .optional(),
  ageCategoryId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 })
    .optional(),
  seriesId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 })
    .optional(),
  status: z.enum(LEAGUE_STATUS_VALUES).optional().openapi({ example: "ACTIVE" }),
});

export const adminLeagueSeriesDropdownQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({ example: "برتر" }),
  ageCategoryId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 })
    .optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().openapi({ example: "ACTIVE" }),
});

export const adminLeagueGroupsDropdownQuerySchema = paginationQuerySchema.extend({
  leagueEditionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  search: optionalSearchSchema.openapi({ example: "گروه" }),
});

export const adminLeagueTeamsDropdownQuerySchema = adminLeagueGroupsDropdownQuerySchema.extend({
  groupId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 })
    .optional(),
});

export default {
  dropdownSearchQuerySchema,
  teamsDropdownQuerySchema,
  usersDropdownQuerySchema,
  adminLeagueEditionDropdownQuerySchema,
  adminLeagueSeriesDropdownQuerySchema,
  adminLeagueGroupsDropdownQuerySchema,
  adminLeagueTeamsDropdownQuerySchema,
};
