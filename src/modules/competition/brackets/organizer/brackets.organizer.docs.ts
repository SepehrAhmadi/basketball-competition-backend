import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../../shared/schemas.validation.ts";
import {
  createBracketSchema,
  editionIdParamSchema,
  roundNumberParamSchema,
  swapBracketSlotsSchema,
  updateBracketStatusSchema,
  updateRoundBestOfSchema,
} from "../admin/brackets.admin.validation.ts";

const TAG = "Organizer - Bracket";
const basePath = "/organizer/league-editions/{editionId}/bracket";
const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, messages.error.bracket.notFound);
const conflict = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: basePath,
  tags: [TAG],
  summary: "Get knockout bracket of an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Bracket fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.bracket.found,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.view", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: `${basePath}/preview`,
  tags: [TAG],
  summary: "Preview bracket seeding and structure for an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Preview built",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.bracket.preview,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.create", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "post",
  path: basePath,
  tags: [TAG],
  summary: "Create knockout bracket in DRAFT status for an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: createBracketSchema } } },
  },
  responses: {
    "201": {
      description: "Bracket created",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            statusCode: 201,
            messageExample: messages.success.bracket.created,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.create", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "patch",
  path: `${basePath}/rounds/{roundNumber}`,
  tags: [TAG],
  summary: "Update bestOf for a bracket round in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: roundNumberParamSchema,
    body: { content: { "application/json": { schema: updateRoundBestOfSchema } } },
  },
  responses: {
    "200": {
      description: "Round updated",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.bracket.roundUpdated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.update", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition, bracket, or round not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "post",
  path: `${basePath}/swap`,
  tags: [TAG],
  summary: "Swap two initial bracket slots in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: swapBracketSlotsSchema } } },
  },
  responses: {
    "200": {
      description: "Slots swapped",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.bracket.swapped,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.update", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition, bracket, or series slot not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "patch",
  path: `${basePath}/status`,
  tags: [TAG],
  summary: "Publish or unpublish the bracket of an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: updateBracketStatusSchema } } },
  },
  responses: {
    "200": {
      description: "Bracket status updated",
      content: {
        "application/json": {
          schema: successResponseSchema(z.record(z.unknown()), {
            messageExample: messages.success.bracket.statusUpdated,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.update", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or bracket not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});

registry.registerPath({
  method: "delete",
  path: basePath,
  tags: [TAG],
  summary: "Delete the bracket of an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Bracket deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(z.object({ deleted: z.boolean() }), {
            messageExample: messages.success.bracket.deleted,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    "403": { description: "Missing permission: brackets.delete", content: { "application/json": { schema: forbidden } } },
    "404": { description: "Edition or bracket not found", content: { "application/json": { schema: notFound } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflict } } },
  },
});
