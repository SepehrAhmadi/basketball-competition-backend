import { z } from "zod";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../../shared/schemas.validation.ts";
import { incomingFeedQuerySchema } from "./incoming-feed.validation.ts";
import { membershipRequestItemSchema } from "../../membership/membership-requests.docs.ts";
import { userLeagueRegistrationRequestItemSchema } from "../../league-registration/league-registration-requests.docs.ts";
import { organizerMemberInviteItemSchema } from "../../organizer-invite/organizer-invite-requests.docs.ts";

const unifiedIncomingItemSchema = z.union([
  membershipRequestItemSchema,
  userLeagueRegistrationRequestItemSchema,
  organizerMemberInviteItemSchema,
]);

const incomingListDataSchema = paginatedResponseSchema(
  unifiedIncomingItemSchema,
).extend({
  pendingCount: z.number().int(),
});

const summaryDataSchema = z.object({
  incomingPendingCount: z.number().int(),
  teamInvitePendingCount: z.number().int(),
  leagueInvitePendingCount: z.number().int(),
  organizerInvitePendingCount: z.number().int(),
});

const unauthorized = errorResponseSchema(401, "Unauthorized");
const forbidden = errorResponseSchema(403, "Forbidden");

registry.registerPath({
  method: "get",
  path: "/requests/incoming",
  tags: ["Requests"],
  summary:
    "Unified incoming requests feed (team invites, league invites for managed clubs, and organizer staff invites)",
  security: [{ bearerAuth: [] }],
  request: { query: incomingFeedQuerySchema },
  responses: {
    200: {
      description: "Incoming requests fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(incomingListDataSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
    403: { description: "Forbidden", content: { "application/json": { schema: forbidden } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/requests/summary",
  tags: ["Requests"],
  summary: "Pending incoming requests counter (team invites + league invites + organizer staff invites)",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Pending counts fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(summaryDataSchema),
        },
      },
    },
    401: { description: "Unauthorized", content: { "application/json": { schema: unauthorized } } },
  },
});
