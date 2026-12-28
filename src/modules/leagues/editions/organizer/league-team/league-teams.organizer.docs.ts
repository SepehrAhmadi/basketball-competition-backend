import { z } from "zod";
import { messages } from "../../../../../language/message.ts";
import { registry } from "../../../../../swagger/registry.ts";
import {
  organizerIdHeaderSchema,
  paginatedResponseSchema,
} from "../../../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../../../swagger/advisory.docs.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../../swagger/helpers.ts";
import {
  editionIdParamSchema,
  leagueTeamParamSchema,
  leagueMemberParamSchema,
  adminRegisterTeamSchema,
  addMembersSchema,
  leagueTeamsQuerySchema,
  membersQuerySchema,
  candidatesQuerySchema,
  eligibleTeamsQuerySchema,
} from "../../league-editions.validation.ts";
import {
  eligibleTeamSchema as baseEligibleTeamSchema,
  leagueCandidateSchema as baseLeagueCandidateSchema,
  leagueMemberSchema as baseLeagueMemberSchema,
  leagueTeamItemSchema,
} from "../../league-editions.docs.ts";
import { adminLeagueRegistrationRequestSchema } from "../../../../requests/league-registration/admin/league-registration-requests.admin.docs.ts";

const organizerLeagueTeamSchema = leagueTeamItemSchema
  .omit({ can: true })
  .extend({
    playersCount: z.number().int(),
    issues: z.array(advisorySchema),
    unregisterLock: z.union([advisorySchema, z.null()]),
  });

const organizerEligibleTeamSchema = baseEligibleTeamSchema.extend({
  isManagedByCaller: z.boolean().optional(),
});

const organizerMemberSchema = baseLeagueMemberSchema.extend({
  phone: z.string(),
  birthDate: z.string().nullable(),
});

const organizerCandidateSchema = baseLeagueCandidateSchema
  .omit({ canToggle: true, toggleLock: true })
  .extend({
    phone: z.string(),
    birthDate: z.string().nullable(),
  });

const TAG = "Organizer - League Teams & Roster";
const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const notFoundError = errorResponseSchema(404, messages.error.leagueTeam.notFound);
const conflictError = errorResponseSchema(409, "Conflict");

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/eligible-teams",
  tags: [TAG],
  summary: "List teams eligible for invitation/registration in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    query: eligibleTeamsQuerySchema,
  },
  responses: {
    "200": {
      description: "Eligible teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerEligibleTeamSchema),
            { messageExample: messages.success.leagueTeam.eligibleList },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-teams.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/teams",
  tags: [TAG],
  summary: "List registered teams of an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    query: leagueTeamsQuerySchema,
  },
  responses: {
    "200": {
      description: "League teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerLeagueTeamSchema).extend({
              registerLock: z.union([advisorySchema, z.null()]),
            }),
            { messageExample: messages.success.leagueTeam.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-teams.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueEdition.notFound) } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-editions/{editionId}/teams",
  tags: [TAG],
  summary: "Invite a team (consent-first) or register directly if caller manages the club",
  request: {
    headers: organizerIdHeaderSchema,
    params: editionIdParamSchema,
    body: { content: { "application/json": { schema: adminRegisterTeamSchema } } },
  },
  responses: {
    "201": {
      description: "Team registered directly or ORGANIZER_INVITE created",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.union([
              z.object({ mode: z.literal("DIRECT"), leagueTeam: organizerLeagueTeamSchema }),
              z.object({ mode: z.literal("REQUEST"), request: adminLeagueRegistrationRequestSchema }),
            ]),
            {
              statusCode: 201,
              messageExample: messages.success.leagueRegistrationRequest.invited,
            },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-teams.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "League edition or team not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/teams/{leagueTeamId}",
  tags: [TAG],
  summary: "Withdraw a team from an organizer edition",
  request: { headers: organizerIdHeaderSchema, params: leagueTeamParamSchema },
  responses: {
    "200": {
      description: "Team removed",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.leagueTeam.removed,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-teams.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team not found in edition", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: [TAG],
  summary: "List league roster for a team in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: leagueTeamParamSchema,
    query: membersQuerySchema,
  },
  responses: {
    "200": {
      description: "League roster fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerMemberSchema).extend({
              playersCount: z.number().int(),
              minPlayersPerTeam: z.number().int().nullable(),
              maxPlayersPerTeam: z.number().int().nullable(),
              issues: z.array(advisorySchema),
              addPlayersLock: z.union([advisorySchema, z.null()]),
              rosterLock: z.union([advisorySchema, z.null()]),
            }),
            { messageExample: messages.success.leagueRoster.list },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-roster.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team not found in edition", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/league-editions/{editionId}/teams/{leagueTeamId}/members/candidates",
  tags: [TAG],
  summary: "List roster candidates for a team in an organizer edition",
  request: {
    headers: organizerIdHeaderSchema,
    params: leagueTeamParamSchema,
    query: candidatesQuerySchema,
  },
  responses: {
    "200": {
      description: "Roster candidates fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(
            paginatedResponseSchema(organizerCandidateSchema).extend({
              playersCount: z.number().int(),
              minPlayersPerTeam: z.number().int().nullable(),
              maxPlayersPerTeam: z.number().int().nullable(),
              issues: z.array(advisorySchema),
              addPlayersLock: z.union([advisorySchema, z.null()]),
              rosterLock: z.union([advisorySchema, z.null()]),
            }),
            { messageExample: messages.success.leagueRoster.candidates },
          ),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-roster.view", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team not found in edition", content: { "application/json": { schema: notFoundError } } },
  },
});

registry.registerPath({
  method: "post",
  path: "/organizer/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: [TAG],
  summary: "Add members from the club's live roster to the edition snapshot",
  request: {
    headers: organizerIdHeaderSchema,
    params: leagueTeamParamSchema,
    body: { content: { "application/json": { schema: addMembersSchema } } },
  },
  responses: {
    "201": {
      description: "Members added",
      content: {
        "application/json": {
          schema: successResponseSchema(z.array(organizerMemberSchema), {
            statusCode: 201,
            messageExample: messages.success.leagueRoster.added,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-roster.create", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Team or member not found", content: { "application/json": { schema: notFoundError } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});

registry.registerPath({
  method: "delete",
  path: "/organizer/league-editions/{editionId}/teams/{leagueTeamId}/members/{memberId}",
  tags: [TAG],
  summary: "Remove a member from an edition roster snapshot",
  request: { headers: organizerIdHeaderSchema, params: leagueMemberParamSchema },
  responses: {
    "200": {
      description: "Member removed",
      content: {
        "application/json": {
          schema: successResponseSchema(z.null(), {
            messageExample: messages.success.leagueRoster.removed,
          }),
        },
      },
    },
    "401": { description: "Unauthorized", content: { "application/json": { schema: unauthorizedError } } },
    "403": { description: "Missing permission: league-roster.delete", content: { "application/json": { schema: forbiddenError } } },
    "404": { description: "Member not found", content: { "application/json": { schema: errorResponseSchema(404, messages.error.leagueRoster.notFound) } } },
    "409": { description: "Conflict", content: { "application/json": { schema: conflictError } } },
  },
});
