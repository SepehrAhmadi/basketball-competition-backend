import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { editionSummarySchema } from "../../../../swagger/edition-summary.docs.ts";
import {
  editionIdParamSchema,
  updateFormatSchema,
} from "../admin/format.admin.validation.ts";

const organizerLeagueFormatSchema = z.object({
  edition: editionSummarySchema,
  lock: z.union([advisorySchema, z.null()]),
});

const TAG = "Organizer - League Format";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.leagueEdition.notFound);
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/format",
  tags: [TAG],
  summary: "Get the competition format of an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League format fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueFormatSchema, {
            messageExample: messages.success.leagueFormat.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.view or competition.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "put",
  path: "/organizer/league-editions/{editionId}/format",
  tags: [TAG],
  summary: "Replace the competition format of an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: updateFormatSchema } } },
  },
  responses: {
    "200": {
      description: "League format updated",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerLeagueFormatSchema, {
            messageExample: messages.success.leagueFormat.updated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: leagues.update", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});
