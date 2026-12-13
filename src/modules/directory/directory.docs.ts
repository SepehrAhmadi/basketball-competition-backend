import { z } from "zod";
import { messages } from "../../language/message.ts";
import { registry } from "../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../shared/schemas.validation.ts";
import { directoryQuerySchema } from "./directory.validation.ts";

export const directoryOrganizationCardSchema = z
  .object({
    entityType: z.literal("ORGANIZATION"),
    id: z.number().openapi({ example: 1 }),
    name: z.string().openapi({ example: "باشگاه عقاب" }),
    logoUrl: z.string().nullable().openapi({ example: null }),
    city: z.string().nullable().openapi({ example: "تهران" }),
    activeTeamsCount: z.number().openapi({ example: 4 }),
  })
  .openapi("DirectoryOrganizationCard");

export const directoryTeamCardSchema = z
  .object({
    entityType: z.literal("TEAM"),
    id: z.number().openapi({ example: 12 }),
    name: z.string().openapi({ example: "عقاب جوانان" }),
    logoUrl: z.string().nullable().openapi({ example: null }),
    organization: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "باشگاه عقاب" }),
    }),
    ageCategory: z
      .object({
        id: z.number().openapi({ example: 2 }),
        name: z.string().openapi({ example: "جوانان" }),
      })
      .nullable(),
  })
  .openapi("DirectoryTeamCard");

const directoryListResponseSchema = paginatedResponseSchema(
  z.union([directoryOrganizationCardSchema, directoryTeamCardSchema]),
).extend({
  mode: z.enum(["all", "organization", "team"]).openapi({ example: "organization" }),
});

registry.registerPath({
  method: "get",
  path: "/directory",
  tags: ["Directory"],
  summary: "Browse organizations and search organizations/teams (public)",
  description:
    "When called without `q`, `type`, or `ageCategoryId`, defaults to listing active organizations. When searching (`q`) or setting `type=all`, returns unified typed cards (`ORGANIZATION` | `TEAM`).",
  security: [],
  request: {
    query: directoryQuerySchema,
  },
  responses: {
    "200": {
      description: "Directory items fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(directoryListResponseSchema, {
            messageExample: messages.success.directory.list,
          }),
        },
      },
    },
    "400": {
      description: "Invalid query parameters",
      content: {
        "application/json": { schema: errorResponseSchema(400) },
      },
    },
  },
});
