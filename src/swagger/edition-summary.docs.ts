import "./zod-extend.ts";
import { z } from "zod";

export const leagueRoleEnumSchema = z
  .enum(["MANAGER", "HEAD_COACH", "COACH", "PLAYER"])
  .openapi("LeagueRoleEnum");

export const editionSummarySchema = z
  .object({
    id: z.number().openapi({ example: 3 }),
    status: z
      .enum(["INACTIVE", "REGISTRATION", "ACTIVE", "FINISHED"])
      .openapi({ example: "ACTIVE" }),
    format: z
      .enum(["GROUPS_KNOCKOUT", "SINGLE_GROUP_KNOCKOUT", "KNOCKOUT_ONLY"])
      .nullable()
      .openapi({ example: "GROUPS_KNOCKOUT" }),
    winPoints: z.number().openapi({ example: 2 }),
    lossPoints: z.number().openapi({ example: 1 }),
    groupRoundType: z
      .enum(["ONE_ROUND", "DOUBLE_ROUND"])
      .nullable()
      .openapi({ example: "ONE_ROUND" }),
    defaultQualifiersPerGroup: z.number().nullable().openapi({ example: 2 }),
    rosterDeadline: z.string().nullable().openapi({ example: "1404/05/20" }),
    maxTeams: z.number().nullable().openapi({ example: 16 }),
    registrationMode: z
      .enum(["OPEN", "APPROVAL_REQUIRED"])
      .openapi({ example: "OPEN" }),
    minPlayersPerTeam: z.number().nullable().openapi({ example: 5 }),
    maxPlayersPerTeam: z.number().nullable().openapi({ example: 12 }),
    series: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "ستارگان" }),
      logoUrl: z.string().nullable().openapi({
        example: "/uploads/league-series/series-1.png",
        description: "Absolute public URL built from BASE_URL",
      }),
    }),
    season: z.object({
      id: z.number().openapi({ example: 2 }),
      name: z.string().openapi({ example: "فصل ۱۴۰۴" }),
    }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "نوجوانان" }),
    }),
  })
  .openapi("EditionSummary");
