import { z } from "zod";
import { messages } from "../../../../../language/message.ts";
import { registry } from "../../../../../swagger/registry.ts";
import { paginatedResponseSchema } from "../../../../../shared/schemas.validation.ts";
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

const leagueTeamSchema = leagueTeamItemSchema
  .omit({ can: true })
  .extend({
    playersCount: z.number().int().openapi({ example: 5 }),
    issues: z.array(advisorySchema),
    unregisterLock: z.union([advisorySchema, z.null()]),
  })
  .openapi("AdminLeagueEditionTeam");

const leagueTeamListDataSchema = paginatedResponseSchema(
  leagueTeamSchema,
).extend({
  registerLock: z.union([advisorySchema, z.null()]),
});

import { adminLeagueRegistrationRequestSchema } from "../../../../requests/league-registration/admin/league-registration-requests.admin.docs.ts";

const eligibleTeamSchema = baseEligibleTeamSchema
  .extend({
    isManagedByCaller: z.boolean().optional().openapi({ example: false }),
  })
  .openapi("AdminEligibleTeam");

const eligibleTeamListDataSchema = paginatedResponseSchema(eligibleTeamSchema);

const memberSchema = baseLeagueMemberSchema
  .extend({
    phone: z.string().openapi({ example: "09123456789" }),
    birthDate: z.string().nullable().openapi({ example: "1390/05/12" }),
  })
  .openapi("AdminLeagueEditionMember");

const memberListDataSchema = paginatedResponseSchema(memberSchema).extend({
  playersCount: z.number().int(),
  minPlayersPerTeam: z.number().int().nullable(),
  maxPlayersPerTeam: z.number().int().nullable(),
  issues: z.array(advisorySchema),
  addPlayersLock: z.union([advisorySchema, z.null()]),
  rosterLock: z.union([advisorySchema, z.null()]),
});

const candidateSchema = baseLeagueCandidateSchema
  .omit({ canToggle: true, toggleLock: true })
  .extend({
    phone: z.string().openapi({ example: "09123456789" }),
    birthDate: z.string().nullable().openapi({ example: "1390/05/12" }),
  })
  .openapi("AdminLeagueEditionCandidate");

const candidateListDataSchema = paginatedResponseSchema(candidateSchema).extend(
  {
    playersCount: z.number().int(),
    minPlayersPerTeam: z.number().int().nullable(),
    maxPlayersPerTeam: z.number().int().nullable(),
    issues: z.array(advisorySchema),
    addPlayersLock: z.union([advisorySchema, z.null()]),
    rosterLock: z.union([advisorySchema, z.null()]),
  },
);

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad request");
const conflictError = errorResponseSchema(409, "Conflict");
const leagueTeamNotFound = errorResponseSchema(
  404,
  messages.error.leagueTeam.notFound,
);

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/eligible-teams",
  tags: ["Admin - League Teams"],
  summary: "List teams eligible for registration (admin)",
  request: { params: editionIdParamSchema, query: eligibleTeamsQuerySchema },
  responses: {
    "200": {
      description: "Eligible teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(eligibleTeamListDataSchema, {
            messageExample: messages.success.leagueTeam.eligibleList,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-teams.create",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/teams",
  tags: ["Admin - League Teams"],
  summary: "List registered teams (admin)",
  request: { params: editionIdParamSchema, query: leagueTeamsQuerySchema },
  responses: {
    "200": {
      description: "League teams fetched. Admin responses carry lock advisories instead of `can` flags.",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueTeamListDataSchema, {
            messageExample: messages.success.leagueTeam.list,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-teams.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League edition not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/teams",
  tags: ["Admin - League Teams"],
  summary: "Invite a team to a league edition (or register directly if caller manages the club)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: adminRegisterTeamSchema } },
    },
  },
  responses: {
    "201": {
      description:
        "Returns `{ mode: \"DIRECT\", leagueTeam }` if caller manages the team's organization, or `{ mode: \"REQUEST\", request }` for an ORGANIZER_INVITE.",
      content: {
        "application/json": {
          schema: successResponseSchema(
            z.union([
              z.object({
                mode: z.literal("DIRECT"),
                leagueTeam: leagueTeamSchema,
              }),
              z.object({
                mode: z.literal("REQUEST"),
                request: adminLeagueRegistrationRequestSchema,
              }),
            ]),
            {
              statusCode: 201,
              messageExample: messages.success.leagueRegistrationRequest.invited,
            },
          ),
        },
      },
    },
    "400": {
      description: "Team not active, without active roster, or club has no active manager",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-teams.create",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League edition or team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description:
        "Already registered, pending request/invite exists, registration closed, deadline passed, or capacity full",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/teams/{leagueTeamId}",
  tags: ["Admin - League Teams"],
  summary: "Withdraw a team (admin)",
  request: { params: leagueTeamParamSchema },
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
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-teams.delete",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team not found in this league edition",
      content: { "application/json": { schema: leagueTeamNotFound } },
    },
    "409": {
      description:
        "Unregister from ACTIVE edition forbidden or team has games in this edition",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: ["Admin - League Teams"],
  summary: "List league roster (admin, includes phone and birth date)",
  request: { params: leagueTeamParamSchema, query: membersQuerySchema },
  responses: {
    "200": {
      description: "League roster fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(memberListDataSchema, {
            messageExample: messages.success.leagueRoster.list,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-roster.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team not found in this league edition",
      content: { "application/json": { schema: leagueTeamNotFound } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/teams/{leagueTeamId}/members/candidates",
  tags: ["Admin - League Teams"],
  summary: "List roster candidates (admin)",
  request: { params: leagueTeamParamSchema, query: candidatesQuerySchema },
  responses: {
    "200": {
      description: "Candidates fetched. Admin responses carry lock advisories instead of `can` flags.",
      content: {
        "application/json": {
          schema: successResponseSchema(candidateListDataSchema, {
            messageExample: messages.success.leagueRoster.candidates,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-roster.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team not found in this league edition",
      content: { "application/json": { schema: leagueTeamNotFound } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: ["Admin - League Teams"],
  summary: "Add members to league roster (admin)",
  request: {
    params: leagueTeamParamSchema,
    body: {
      content: { "application/json": { schema: addMembersSchema } },
    },
  },
  responses: {
    "201": {
      description: "Members added",
      content: {
        "application/json": {
          schema: successResponseSchema(z.array(memberSchema), {
            statusCode: 201,
            messageExample: messages.success.leagueRoster.added,
          }),
        },
      },
    },
    "400": {
      description: "Age ineligible or birth date missing",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-roster.create",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team or member not found (missing member ids are listed)",
      content: { "application/json": { schema: leagueTeamNotFound } },
    },
    "409": {
      description: "Already in roster or player in another team",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/teams/{leagueTeamId}/members/{memberId}",
  tags: ["Admin - League Teams"],
  summary: "Remove a member from league roster (admin)",
  request: { params: leagueMemberParamSchema },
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
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: league-roster.delete",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Roster member not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(
            404,
            messages.error.leagueRoster.notFound,
          ),
        },
      },
    },
    "409": {
      description: "Registration closed or removing the last player of a team in an ACTIVE league edition",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

