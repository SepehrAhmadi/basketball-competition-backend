import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import {
  editionIdParamSchema,
  optionalSearchSchema,
  paginationQuerySchema,
} from "../../../shared/schemas.validation.ts";

export { editionIdParamSchema };

export const leagueTeamParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  leagueTeamId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const leagueMemberParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  leagueTeamId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  memberId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const registerTeamSchema = z
  .object({
    teamId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
  })
  .strict();

export const adminRegisterTeamSchema = z
  .object({
    teamId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
    note: z
      .string()
      .trim()
      .max(500)
      .optional()
      .openapi({ example: "خوشحال می‌شویم تیم شما در این دوره حضور داشته باشد." }),
  })
  .strict();

export const addMembersSchema = z
  .object({
    teamMemberIds: z.array(
      z.coerce
        .number({ invalid_type_error: "The value must be a number" })
        .int()
        .positive()
        .openapi({ example: 1 }),
    ).min(1).max(50),
  })
  .strict();

export const publicLeagueEditionListQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(["REGISTRATION", "ACTIVE", "FINISHED"]).optional(),
    openRegistration: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional()
      .openapi({
        example: "true",
        description:
          "Limit to REGISTRATION editions whose rosterDeadline is null or today/future (Asia/Tehran).",
      }),
    organizerId: z.coerce
      .number()
      .int()
      .positive()
      .optional()
      .openapi({ example: 1 }),
    province: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(100).optional(),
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
  })
  .superRefine((data, ctx) => {
    if (data.seasonId !== undefined && data.organizerId === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "برای فیلتر بر اساس فصل، ارسال شناسه برگزارکننده (organizerId) الزامی است",
        path: ["organizerId"],
      });
    }
  });

export const myLeagueEditionsQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(["PENDING_APPROVAL", "REGISTRATION", "ACTIVE", "FINISHED"])
    .optional(),
  seriesId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({
      example: 1,
      description:
        "Limit to editions of one league series. Unknown or unrelated series return an empty list.",
    }),
});

export const leagueTeamsQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "عقاب",
    description:
      "Team name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
});

export const membersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(["COACH", "PLAYER"]).optional(),
});

export const candidatesQuerySchema = membersQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "علی",
    description:
      "Member name or phone contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
});

export const eligibleTeamsQuerySchema = paginationQuerySchema.extend({
  search: optionalSearchSchema.openapi({
    example: "عقاب",
    description:
      "Team name contains. Trimmed, with Arabic ي/ك mapped to Persian ی/ک.",
  }),
  organizationId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .openapi({ example: 1 }),
  sameAgeCategoryOnly: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional()
    .openapi({
      example: "false",
      description:
        "When true, only return teams whose ageCategoryId matches the league edition.",
    }),
});

export default {
  editionIdParamSchema,
  leagueTeamParamSchema,
  leagueMemberParamSchema,
  registerTeamSchema,
  adminRegisterTeamSchema,
  addMembersSchema,
  publicLeagueEditionListQuerySchema,
  myLeagueEditionsQuerySchema,
  leagueTeamsQuerySchema,
  membersQuerySchema,
  candidatesQuerySchema,
  eligibleTeamsQuerySchema,
};
