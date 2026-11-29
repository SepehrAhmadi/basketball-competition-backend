import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";

const idField = (example: number) =>
  z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example });

export const editionIdParamSchema = z.object({
  editionId: idField(1),
});

export const leagueTeamParamSchema = z.object({
  editionId: idField(1),
  leagueTeamId: idField(1),
});

export const leagueMemberParamSchema = z.object({
  editionId: idField(1),
  leagueTeamId: idField(1),
  memberId: idField(1),
});

export const registerTeamSchema = z
  .object({
    teamId: idField(1),
  })
  .strict();

export const addMembersSchema = z
  .object({
    teamSeasonMemberIds: z.array(idField(1)).min(1).max(50),
  })
  .strict();

export const publicLeagueEditionListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["REGISTRATION", "ACTIVE", "FINISHED"]).optional(),
  seasonId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  seriesId: z.coerce.number().int().positive().optional().openapi({ example: 1 }),
  ageCategoryId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
  search: optionalSearchSchema.openapi({
    example: "Ø¨Ø±ØªØ±",
    description:
      "Series name contains. Trimmed, with Arabic ÙŠ/Ùƒ mapped to Persian ÛŒ/Ú©.",
  }),
});

export const myLeagueEditionsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["REGISTRATION", "ACTIVE", "FINISHED"]).optional(),
});

export const leagueTeamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "Ø¹Ù‚Ø§Ø¨" }),
});

export const membersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(["COACH", "PLAYER"]).optional(),
});

export const candidatesQuerySchema = membersQuerySchema.extend({
  search: z.string().optional().openapi({ example: "Ø¹Ù„ÛŒ" }),
});

export const eligibleTeamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "Ø¹Ù‚Ø§Ø¨" }),
  organizationId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
});

export default {
  editionIdParamSchema,
  leagueTeamParamSchema,
  leagueMemberParamSchema,
  registerTeamSchema,
  addMembersSchema,
  publicLeagueEditionListQuerySchema,
  myLeagueEditionsQuerySchema,
  leagueTeamsQuerySchema,
  membersQuerySchema,
  candidatesQuerySchema,
  eligibleTeamsQuerySchema,
};
