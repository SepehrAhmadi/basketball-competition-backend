import { z } from "zod";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../../shared/schemas.validation.ts";
import { sentFeedQuerySchema } from "./sent-feed.validation.ts";
import { membershipRequestItemSchema } from "../../membership/membership-requests.docs.ts";
import { userLeagueRegistrationRequestItemSchema } from "../../league-registration/league-registration-requests.docs.ts";

const unifiedSentItemSchema = z.union([
  membershipRequestItemSchema,
  userLeagueRegistrationRequestItemSchema,
]);

const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");
const notFound = errorResponseSchema(404, "NotFound");

registry.registerPath({
  method: "get",
  path: "/requests/sent",
  tags: ["Requests"],
  summary:
    "Unified sent requests feed (team membership invites and/or league registration requests)",
  security: [{ bearerAuth: [] }],
  request: { query: sentFeedQuerySchema },
  responses: {
    200: {
      description: "Sent requests fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(unifiedSentItemSchema),
          ),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
    404: { description: "Team not found", content: { "application/json": { schema: notFound } } },
  },
});
