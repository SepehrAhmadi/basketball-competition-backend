import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../../shared/schemas.validation.ts";
import {
  adminLeagueEditionDropdownQuerySchema,
  adminLeagueGroupsDropdownQuerySchema,
  adminLeagueSeriesDropdownQuerySchema,
  adminLeagueTeamsDropdownQuerySchema,
  dropdownSearchQuerySchema,
} from "../dropdowns.validation.ts";

const dropdownItemSchema = z.object({
  value: z.number(),
  label: z.string(),
});

const TAG = "Organizer - Dropdowns";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, messages.error.leagueEdition.notFound);

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/seasons",
  tags: [TAG],
  summary: "List seasons owned by the active organizer for selectors",
  request: { headers: organizerIdHeaderSchema, query: dropdownSearchQuerySchema },
  responses: {
    "200": {
      description: "Seasons dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(dropdownItemSchema.extend({ isActive: z.boolean() })),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/age-categories",
  tags: [TAG],
  summary: "List platform-standard age categories for organizer selectors (read-only)",
  request: { headers: organizerIdHeaderSchema, query: dropdownSearchQuerySchema },
  responses: {
    "200": {
      description: "Age categories dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(dropdownItemSchema),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/organizations",
  tags: [TAG],
  summary: "List active clubs/organizations for organizer invitation/filter selectors",
  request: { headers: organizerIdHeaderSchema, query: dropdownSearchQuerySchema },
  responses: {
    "200": {
      description: "Organizations dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(dropdownItemSchema.extend({ status: z.string() })),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/league-series",
  tags: [TAG],
  summary: "List league series owned by the active organizer for selectors",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueSeriesDropdownQuerySchema },
  responses: {
    "200": {
      description: "League series dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(
              dropdownItemSchema.extend({ status: z.string(), ageCategoryId: z.number() }),
            ),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/league-editions",
  tags: [TAG],
  summary: "List league editions owned by the active organizer for selectors",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueEditionDropdownQuerySchema },
  responses: {
    "200": {
      description: "League editions dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(
              dropdownItemSchema.extend({
                status: z.string(),
                seasonId: z.number(),
                ageCategoryId: z.number(),
                seriesId: z.number(),
              }),
            ),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/league-groups",
  tags: [TAG],
  summary: "List groups of an edition owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueGroupsDropdownQuerySchema },
  responses: {
    "200": {
      description: "Groups dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(dropdownItemSchema),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFound } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/dropdowns/league-teams",
  tags: [TAG],
  summary: "List registered teams of an edition owned by the active organizer",
  request: { headers: organizerIdHeaderSchema, query: adminLeagueTeamsDropdownQuerySchema },
  responses: {
    "200": {
      description: "League teams dropdown options",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(
              dropdownItemSchema.extend({
                organizationName: z.string().nullable(),
                groupId: z.number().nullable(),
              }),
            ),
            { messageExample: messages.success.dropdown.fetched },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFound } } },
  },
});
