import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { idParamSchema } from "../../../shared/schemas.validation.ts";

const publicOrganizationSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "باشگاه عقاب" }),
    logoUrl: z.string().nullable().openapi({ example: null }),
    city: z.string().nullable().openapi({ example: "تهران" }),
    description: z.string().nullable().openapi({ example: "باشگاه بسکتبال عقاب" }),
    stats: z.object({
      activeTeamsCount: z.number().openapi({ example: 4 }),
      activeMembersCount: z.number().openapi({ example: 48 }),
      editionsCount: z.number().openapi({ example: 3 }),
    }),
    teams: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        logoUrl: z.string().nullable(),
        foundedDate: z.string().nullable(),
        ageCategory: z
          .object({ id: z.number(), name: z.string() })
          .nullable(),
      }),
    ),
    editions: z.array(
      z.object({
        id: z.number(),
        status: z.string(),
        series: z.object({
          id: z.number(),
          name: z.string(),
          logoUrl: z.string().nullable(),
          ageCategory: z.object({ id: z.number(), name: z.string() }),
        }),
        season: z.object({ id: z.number(), name: z.string() }),
        teams: z.array(
          z.object({
            leagueTeamId: z.number(),
            teamId: z.number(),
            teamName: z.string(),
          }),
        ),
      }),
    ),
  })
  .openapi("PublicOrganizationProfile");

registry.registerPath({
  method: "get",
  path: "/public/organizations/{id}",
  tags: ["Public Profiles"],
  summary: "Get public organization profile",
  description:
    "Returns public info, summary counts, active teams, and public league editions for an ACTIVE organization without private contact details.",
  security: [],
  request: {
    params: idParamSchema,
  },
  responses: {
    "200": {
      description: "Organization public profile fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicOrganizationSchema, {
            messageExample: messages.success.organization.found,
          }),
        },
      },
    },
    "404": {
      description: "Organization not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.organization.notFound),
        },
      },
    },
  },
});
