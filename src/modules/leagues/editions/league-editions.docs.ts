import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { paginatedResponseSchema } from "../../../shared/schemas.validation.ts";
import { advisorySchema } from "../../../swagger/advisory.docs.ts";
import {
  editionSummarySchema,
  leagueRoleEnumSchema,
} from "../../../swagger/edition-summary.docs.ts";
import {
  editionIdParamSchema,
  leagueTeamParamSchema,
  leagueMemberParamSchema,
  registerTeamSchema,
  addMembersSchema,
  publicLeagueEditionListQuerySchema,
  myLeagueEditionsQuerySchema,
  leagueTeamsQuerySchema,
  membersQuerySchema,
  candidatesQuerySchema,
  eligibleTeamsQuerySchema,
} from "./league-editions.validation.ts";

const leagueCanSchema = z
  .object({
    view: z.boolean().openapi({ example: true }),
    registerTeam: z.boolean().openapi({ example: false }),
  })
  .openapi("LeagueEditionCan");

const leagueTeamCanSchema = z
  .object({
    manageRoster: z.boolean().openapi({ example: false }),
    unregister: z.boolean().openapi({ example: false }),
  })
  .openapi("LeagueTeamCan");

export const leagueEditionSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    series: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "ستارگان" }),
      logoUrl: z.string().nullable().openapi({
        example: "/uploads/league-series/series-1.png",
        description: "Absolute public URL built from BASE_URL",
      }),
    }),
    description: z.string().nullable().openapi({ example: null }),
    status: z.string().openapi({ example: "REGISTRATION" }),
    startDate: z.string().nullable().openapi({ example: "1404/06/01" }),
    endDate: z.string().nullable().openapi({ example: "1404/09/01" }),
    rosterDeadline: z.string().nullable().openapi({ example: "1404/05/20" }),
    ageCategoryCutoffId: z.number().openapi({ example: 1 }),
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
    defaultQualifiersPerGroup: z
      .number()
      .nullable()
      .openapi({ example: 2 }),
    maxTeams: z.number().nullable().openapi({ example: 16 }),
    registrationMode: z
      .enum(["OPEN", "APPROVAL_REQUIRED"])
      .openapi({ example: "OPEN" }),
    minPlayersPerTeam: z.number().nullable().openapi({ example: 5 }),
    maxPlayersPerTeam: z.number().nullable().openapi({ example: 12 }),
    ageCategory: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "نوجوانان" }),
    }),
    season: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "فصل ۱۴۰۴" }),
    }),
    minBirthDate: z.string().nullable().openapi({ example: "1390/10/11" }),
    teamsCount: z.number().openapi({ example: 4 }),
    remainingSlots: z.number().nullable().openapi({ example: 12 }),
    isFull: z.boolean().openapi({ example: false }),
    createdAt: z.date().openapi({ example: "2026-01-01T10:00:00.000Z" }),
    updatedAt: z.date().openapi({ example: "2026-01-01T10:00:00.000Z" }),
    can: leagueCanSchema.optional(),
    registerLock: z.union([advisorySchema, z.null()]).optional(),
  })
  .openapi("LeagueEdition");

const leagueListDataSchema = paginatedResponseSchema(leagueEditionSchema);

export const leagueTeamItemSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    status: z.string().openapi({ example: "ACTIVE" }),
    team: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "عقاب" }),
      logoUrl: z.string().nullable().openapi({ example: null }),
    }),
    organization: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "باشگاه عقاب" }),
    }),
    teamStatus: z
      .enum(["ACTIVE", "INACTIVE", "DELETED"])
      .optional()
      .openapi({
        example: "ACTIVE",
        description:
          "Present only for FINISHED leagues, which keep showing " +
          "soft-deleted teams so the frontend can render them differently.",
      }),
    membersCount: z.number().openapi({ example: 5 }),
    createdAt: z.date().openapi({ example: "2026-01-01T10:00:00.000Z" }),
    can: leagueTeamCanSchema.optional(),
  })
  .openapi("LeagueTeamItem");

const leagueTeamListDataSchema = paginatedResponseSchema(leagueTeamItemSchema);

export const leagueMemberSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    teamMemberId: z.number().nullable().openapi({ example: 3 }),
    userId: z.number().openapi({ example: 7 }),
    fullName: z.string().openapi({ example: "علی رضایی" }),
    avatarUrl: z.string().nullable().openapi({ example: null }),
    role: z.string().openapi({ example: "PLAYER" }),
    jerseyNumber: z.number().nullable().openapi({ example: 10 }),
    isHeadCoach: z.boolean().openapi({ example: false }),
  })
  .openapi("LeagueMember");

const leagueMemberListDataSchema = paginatedResponseSchema(
  leagueMemberSchema,
).extend({
  playersCount: z.number().int(),
  minPlayersPerTeam: z.number().int().nullable(),
  maxPlayersPerTeam: z.number().int().nullable(),
  issues: z.array(advisorySchema),
  addPlayersLock: z.union([advisorySchema, z.null()]),
  can: leagueTeamCanSchema.optional(),
});

export const leagueCandidateSchema = leagueMemberSchema
  .omit({ id: true })
  .extend({
    leagueTeamMemberId: z
      .number()
      .nullable()
      .openapi({
        example: 31,
        description:
          "Null when `selected` is false. Use as `memberId` for DELETE.",
      }),
    canToggle: z.boolean().openapi({ example: true }),
    toggleLock: z
      .union([advisorySchema, z.null()])
      .openapi({
        example: null,
        description:
          "Why this row cannot be toggled. Codes: `OWN_ROW`, `MANAGER_ONLY`. " +
          "Null also means \"no specific row rule\" — view-only roles get " +
          "`canToggle: false` with a null lock.",
      }),
    selected: z.boolean().openapi({ example: false }),
    eligible: z.boolean().openapi({ example: true }),
    ineligibility: z
      .union([advisorySchema, z.null()])
      .openapi({
        example: null,
        description:
          "Why this player cannot be added. Codes: `BIRTH_DATE_MISSING`, " +
          "`TOO_OLD`, `IN_OTHER_TEAM`.",
      }),
  })
  .openapi("LeagueCandidate");

const leagueCandidateListDataSchema = paginatedResponseSchema(
  leagueCandidateSchema,
).extend({
  playersCount: z.number().int(),
  minPlayersPerTeam: z.number().int().nullable(),
  maxPlayersPerTeam: z.number().int().nullable(),
  issues: z.array(advisorySchema),
  addPlayersLock: z.union([advisorySchema, z.null()]),
});

export const eligibleTeamSchema = z
  .object({
    team: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "عقاب" }),
      logoUrl: z.string().nullable().openapi({ example: null }),
      ageCategory: z
        .object({
          id: z.number().openapi({ example: 1 }),
          name: z.string().openapi({ example: "نوجوانان" }),
        })
        .nullable()
        .optional(),
    }),
    organization: z.object({
      id: z.number().openapi({ example: 1 }),
      name: z.string().openapi({ example: "باشگاه عقاب" }),
    }),
    activeRosterCount: z.number().openapi({ example: 8 }),
    alreadyRegistered: z.boolean().openapi({ example: false }),
    registrationStatus: z
      .enum(["AVAILABLE", "REGISTERED", "PENDING"])
      .openapi({ example: "AVAILABLE" }),
    pendingRequestId: z.number().int().nullable().openapi({ example: null }),
    pendingDirection: z
      .enum(["CLUB_REQUEST", "ORGANIZER_INVITE"])
      .nullable()
      .openapi({ example: null }),
    matchesAgeCategory: z.boolean().openapi({ example: true }),
    issues: z.array(advisorySchema),
  })
  .openapi("EligibleTeam");

const eligibleTeamListDataSchema = paginatedResponseSchema(eligibleTeamSchema);

const myLeagueEditionSchema = z
  .object({
    edition: editionSummarySchema,
    myRoles: z
      .array(leagueRoleEnumSchema)
      .openapi({ example: ["MANAGER", "HEAD_COACH"] }),
    myTeamsCount: z.number().openapi({ example: 2 }),
    pendingRequestsCount: z.number().openapi({ example: 1 }),
    hasPendingRegistration: z.boolean().openapi({ example: false }),
  })
  .openapi("MyLeagueEdition");

const teamRefSchema = z.object({
  id: z.number().openapi({ example: 12 }),
  name: z.string().openapi({ example: "عقاب" }),
  logoUrl: z.string().nullable().openapi({ example: null }),
});

const organizationRefSchema = z.object({
  id: z.number().openapi({ example: 3 }),
  name: z.string().openapi({ example: "باشگاه عقاب" }),
});

const myLeagueTeamSchema = z
  .object({
    leagueTeamId: z.number().openapi({ example: 5 }),
    team: teamRefSchema,
    organization: organizationRefSchema,
    myRoles: z.array(leagueRoleEnumSchema),
    membersCount: z.number().openapi({ example: 9 }),
    can: leagueTeamCanSchema,
  })
  .openapi("MyLeagueTeam");

const myPendingRegistrationSchema = z.object({
  id: z.number().int(),
  direction: z.enum(["CLUB_REQUEST", "ORGANIZER_INVITE"]),
  status: z.enum(["PENDING"]),
  note: z.string().nullable(),
  createdAt: z.string(),
  team: teamRefSchema,
  organization: organizationRefSchema,
  can: z.object({
    accept: z.boolean(),
    reject: z.boolean(),
    cancel: z.boolean(),
  }),
});

const myTeamsResponseSchema = z
  .object({
    edition: editionSummarySchema,
    items: z.array(myLeagueTeamSchema),
    pendingRequests: z.array(myPendingRegistrationSchema),
    total: z.number(),
  })
  .openapi("MyTeamsResponse");

const leagueTeamDetailSchema = z
  .object({
    id: z.number().openapi({ example: 5 }),
    edition: editionSummarySchema,
    team: teamRefSchema.extend({
      status: z
        .enum(["ACTIVE", "INACTIVE", "DELETED"])
        .optional()
        .openapi({
          example: "ACTIVE",
          description:
            "Present only for FINISHED leagues, which keep showing " +
            "soft-deleted teams so the frontend can render them differently.",
        }),
    }),
    organization: organizationRefSchema,
    group: z
      .object({
        id: z.number().openapi({ example: 3 }),
        name: z.string().openapi({ example: "گروه الف" }),
      })
      .nullable()
      .openapi({ example: null }),
    counts: z.object({
      coaches: z.number().openapi({ example: 2 }),
      players: z.number().openapi({ example: 9 }),
    }),
    myRoles: z.array(leagueRoleEnumSchema),
    can: leagueTeamCanSchema,
  })
  .openapi("LeagueTeamDetail");

const myLeagueListDataSchema = paginatedResponseSchema(myLeagueEditionSchema);

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad request");
const conflictError = errorResponseSchema(409, "Conflict");
const publicNote =
  "Public endpoint. A Bearer token is optional and adds `can` flags.";

registry.registerPath({
  method: "get",
  path: "/league-editions",
  tags: ["League Editions"],
  summary: "List public league editions",
  description:
    publicNote +
    " Supports filtering by `seriesId`, `seasonId`, `ageCategoryId` and `status`. " +
    "INACTIVE editions are hidden from non-admins. Ordered by season start date DESC, then id DESC.",
  security: [],
  request: { query: publicLeagueEditionListQuerySchema },
  responses: {
    "200": {
      description: "Leagues fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueListDataSchema, {
            messageExample: messages.success.leagueEdition.list,
          }),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}",
  tags: ["League Editions"],
  summary: "Get a public league edition",
  description: publicNote,
  security: [],
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "League found",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueEditionSchema, {
            messageExample: messages.success.leagueEdition.found,
          }),
        },
      },
    },
    "404": {
      description: "League not found",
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
  path: "/league-editions/{editionId}/teams",
  tags: ["League Editions"],
  summary: "List registered teams (public)",
  description: publicNote,
  security: [],
  request: { params: editionIdParamSchema, query: leagueTeamsQuerySchema },
  responses: {
    "200": {
      description: "League teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueTeamListDataSchema, {
            messageExample: messages.success.leagueTeam.list,
          }),
        },
      },
    },
    "404": {
      description: "League not found",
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
  path: "/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: ["League Editions"],
  summary: "List league roster (public, safe fields only)",
  description: publicNote,
  security: [],
  request: { params: leagueTeamParamSchema, query: membersQuerySchema },
  responses: {
    "200": {
      description: "League roster fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueMemberListDataSchema, {
            messageExample: messages.success.leagueRoster.list,
          }),
        },
      },
    },
    "404": {
      description: "League or team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueTeam.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/me",
  tags: ["League Editions"],
  summary: "List my league editions",
  description:
    "Editions the caller takes part in (ACTIVE roster row or manager of the team's organization). " +
    "INACTIVE editions are never returned by default. Optional `seriesId` limits the result to one league series; " +
    "an unrelated or unknown series returns 200 with an empty list.",
  request: { query: myLeagueEditionsQuerySchema },
  responses: {
    "200": {
      description: "My leagues fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(myLeagueListDataSchema, {
            messageExample: messages.success.leagueEdition.myList,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/my-teams",
  tags: ["League Editions"],
  summary: "List my teams in a league edition",
  description:
    "Managers see all ACTIVE league teams of the organizations they manage; " +
    "everyone else sees only teams where they have an ACTIVE roster row. " +
    "Not paginated.",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "My league teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(myTeamsResponseSchema, {
            messageExample: messages.success.leagueTeam.myList,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "404": {
      description: "League not found",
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
  path: "/league-editions/{editionId}/teams/{leagueTeamId}",
  tags: ["League Editions"],
  summary: "Get a team registered in an edition (public)",
  description: publicNote,
  security: [],
  request: { params: leagueTeamParamSchema },
  responses: {
    "200": {
      description: "League team found",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueTeamDetailSchema, {
            messageExample: messages.success.leagueTeam.found,
          }),
        },
      },
    },
    "404": {
      description: "League or team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueTeam.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/eligible-teams",
  tags: ["League Editions"],
  summary: "List my teams eligible for registration",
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
    "404": {
      description: "League not found",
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
  path: "/league-editions/{editionId}/teams",
  tags: ["League Editions"],
  summary: "Register a team (manager)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: registerTeamSchema } },
    },
  },
  responses: {
    "201": {
      description: "Team registered",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueTeamItemSchema, {
            statusCode: 201,
            messageExample: messages.success.leagueTeam.registered,
          }),
        },
      },
    },
    "400": {
      description: "Team not active or without active roster",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Not the manager of the team organization",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League or team not found",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description: "Already registered or registration closed",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/league-editions/{editionId}/teams/{leagueTeamId}",
  tags: ["League Editions"],
  summary: "Withdraw a team (manager)",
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
      description: "Not the manager of the team organization",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team not found in this league",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueTeam.notFound),
        },
      },
    },
    "409": {
      description:
        "Already registered, registration closed, unregister from ACTIVE edition forbidden, or team has games in this edition",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/teams/{leagueTeamId}/members/candidates",
  tags: ["League Editions"],
  summary: "List roster candidates (league team members)",
  description:
    "Ordered selected first, then head coach, coaches, players. " +
    "Any ACTIVE member of this league team (manager, league head coach, coach, player) may view; outsiders get 403. Editing is still gated per-row via canToggle. " +
    "`toggleLock` and `ineligibility` explain a false flag; both are null when there is no specific reason.",
  request: { params: leagueTeamParamSchema, query: candidatesQuerySchema },
  responses: {
    "200": {
      description: "Candidates fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(leagueCandidateListDataSchema, {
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
      description: "Not a member of this league team",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team not found in this league",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueTeam.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/league-editions/{editionId}/teams/{leagueTeamId}/members",
  tags: ["League Editions"],
  summary: "Add members to league roster (manager)",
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
          schema: successResponseSchema(z.array(leagueMemberSchema), {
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
      description: "Not the manager of the team organization",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "Team or member not found (missing member ids are listed)",
      content: {
        "application/json": {
          schema: errorResponseSchema(404, messages.error.leagueTeam.notFound),
        },
      },
    },
    "409": {
      description: "Already in roster or player in another team",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/league-editions/{editionId}/teams/{leagueTeamId}/members/{memberId}",
  tags: ["League Editions"],
  summary: "Remove a member from league roster (manager)",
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
      description: "Not the manager of the team organization",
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
      description: "Registration closed or removing the last player of a team in an ACTIVE league",
      content: { "application/json": { schema: conflictError } },
    },
  },
});