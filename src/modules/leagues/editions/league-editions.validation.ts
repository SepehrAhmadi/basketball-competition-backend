import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  optionalSearchSchema,
  paginationQuerySchema,
  idField,
} from "../../../shared/schemas.validation.ts";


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
    example: "برتر",
    description:
      "Series name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
});

export const myLeagueEditionsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["REGISTRATION", "ACTIVE", "FINISHED"]).optional(),
});

export const leagueTeamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "عقاب" }),
});

export const membersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(["COACH", "PLAYER"]).optional(),
});

export const candidatesQuerySchema = membersQuerySchema.extend({
  search: z.string().optional().openapi({ example: "علی" }),
});

export const eligibleTeamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().optional().openapi({ example: "عقاب" }),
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
