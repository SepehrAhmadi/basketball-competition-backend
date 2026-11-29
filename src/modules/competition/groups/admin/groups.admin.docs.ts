import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { registry } from "../../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../../swagger/helpers.ts";
import { advisorySchema } from "../../../../swagger/advisory.docs.ts";
import { standingRowSchema } from "../../standings/standings.docs.ts";
import {
  createGroupSchema,
  groupParamSchema,
  groupTeamParamSchema,
  editionIdParamSchema,
  unassignedTeamsQuerySchema,
  updateGroupSchema,
} from "./groups.admin.validation.ts";

const groupTeamSchema = z
  .object({
    leagueTeamId: z.number().openapi({ example: 11 }),
    team: z
      .object({
        id: z.number().openapi({ example: 5 }),
        name: z.string().openapi({ example: "ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â¹ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â¨" }),
        logoUrl: z.string().nullable().openapi({ example: null }),
      })
      .openapi("GroupTeamItem"),
    organization: z
      .object({
        id: z.number().openapi({ example: 2 }),
        name: z.string().openapi({ example: "ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â¨ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â´ÃƒÆ’Ã…Â¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡ ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â¹ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â¨" }),
      })
      .nullable(),
    teamStatus: z
      .enum(["ACTIVE", "INACTIVE", "DELETED"])
      .optional()
      .openapi({
        example: "ACTIVE",
        description:
          "Present only for FINISHED leagues, which keep showing " +
          "soft-deleted teams so the frontend can render them differently.",
      }),
  })
  .openapi("AdminGroupTeam");

const groupItemSchema = z
  .object({
    id: z.number().openapi({ example: 3 }),
    name: z.string().openapi({ example: "ÃƒÆ’Ã…Â¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â±ÃƒÆ’Ã¢â€žÂ¢Ãƒâ€¹Ã¢â‚¬Â ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡ ÃƒÆ’Ã‹Å“Ãƒâ€šÃ‚Â§ÃƒÆ’Ã¢â€žÂ¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¾ÃƒÆ’Ã¢â€žÂ¢Ãƒâ€šÃ‚Â" }),
    qualifiersOverride: z.number().nullable().openapi({ example: null }),
    qualifiers: z.number().nullable().openapi({ example: 2 }),
    teamsCount: z.number().openapi({ example: 1 }),
    gamesCount: z.number().openapi({ example: 3, description: "Games of the group that are not CANCELED (SCHEDULED + LIVE + FINISHED)." }),
    finishedGamesCount: z.number().openapi({ example: 2, description: "Games of the group with status FINISHED." }),
    issues: z.array(advisorySchema).openapi({
      description:
        "`issues` is always present; an empty array means no issues. " +
        "All group issues are warnings and never block saving. Codes: " +
        "`GROUP_TOO_SMALL`, `QUALIFIERS_EXCEED_TEAMS`, `UNRESOLVED_TIE` " +
        "(emitted only when the group has finished all expected games and " +
        "teams are tied on every criterion).",
    }),
    lock: z.union([advisorySchema, z.null()]).openapi({
      example: null,
      description:
        "Null when the team composition is editable. Code `HAS_GAMES` " +
        "(BLOCKER) when the group has games: assign, move, remove and delete " +
        "are locked; name and `qualifiersOverride` stay editable.",
    }),
    teams: z.array(groupTeamSchema),
    standings: z.array(standingRowSchema).openapi({
      description:
        "Computed table ordered by rank, never stored. Tiebreak chain: table points, " +
        "head-to-head points, head-to-head difference, overall difference, " +
        "pointsFor, then lower leagueTeamId.",
    }),
  })
  .openapi("AdminGroupItem");

const groupSummarySchema = z
  .object({
    id: z.number().openapi({ example: 3 }),
    teamsCount: z.number().openapi({ example: 2 }),
    qualifiers: z.number().nullable().openapi({ example: 2 }),
    issues: z.array(advisorySchema),
  })
  .openapi("AdminGroupSummary");

const groupsListSchema = z
  .object({
    edition: z.object({
      id: z.number().openapi({ example: 1 }),
      format: z.string().nullable().openapi({ example: "GROUPS_KNOCKOUT" }),
      defaultQualifiersPerGroup: z
        .number()
        .nullable()
        .openapi({ example: 2 }),
    }),
    lock: z.union([advisorySchema, z.null()]).openapi({
      example: null,
      description:
        "Null when the grouping is editable. Code `FINISHED` (BLOCKER) when " +
        "the league is finished.",
    }),
    groups: z.array(groupItemSchema),
    unassignedCount: z.number().openapi({ example: 3 }),
    issues: z.array(advisorySchema).openapi({
      description:
        "League-level issues. Code `TEAM_UNASSIGNED` when teams are not " +
        "placed in any group.",
    }),
  })
  .openapi("AdminGroupsList");

const unassignedListSchema = z
  .object({
    items: z.array(groupTeamSchema),
    total: z.number().openapi({ example: 3 }),
    page: z.number().openapi({ example: 1 }),
    pageSize: z.number().openapi({ example: 20 }),
  })
  .openapi("AdminUnassignedTeams");

const deleteGroupSchema = z
  .object({
    unassignedCount: z.number().openapi({ example: 3 }),
    issues: z.array(advisorySchema),
  })
  .openapi("AdminDeleteGroupResult");

const placementSchema = z
  .object({
    affectedGroups: z.array(groupSummarySchema),
    unassignedCount: z.number().openapi({ example: 3 }),
    issues: z.array(advisorySchema),
  })
  .openapi("AdminGroupPlacement");

const unauthorizedError = errorResponseSchema(401, "Unauthorized");
const forbiddenError = errorResponseSchema(403, "Forbidden");
const badRequestError = errorResponseSchema(400, "Bad request");
const conflictError = errorResponseSchema(409, "Conflict");

function notFoundError(message: string) {
  return errorResponseSchema(404, message);
}

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/groups",
  tags: ["Admin - League Groups"],
  summary: "List groups of a league (admin)",
  description:
    "`issues` is always present; an empty array means no issues. All group " +
    "issues are warnings and never block saving. Group issues and " +
    "`TEAM_UNASSIGNED` are only produced for group formats; otherwise " +
    "`issues` is `[]`. `lock` is non-null when edits are blocked.",
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Groups fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(groupsListSchema, {
            messageExample: messages.success.group.list,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/league-editions/{editionId}/groups/unassigned-teams",
  tags: ["Admin - League Groups"],
  summary: "List registered teams without a group (admin)",
  request: {
    params: editionIdParamSchema,
    query: unassignedTeamsQuerySchema,
  },
  responses: {
    "200": {
      description: "Unassigned teams fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(unassignedListSchema, {
            messageExample: messages.success.group.unassignedList,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.view",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.leagueEdition.notFound),
        },
      },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/admin/league-editions/{editionId}/groups",
  tags: ["Admin - League Groups"],
  summary: "Create a group (admin)",
  request: {
    params: editionIdParamSchema,
    body: {
      content: { "application/json": { schema: createGroupSchema } },
    },
  },
  responses: {
    "201": {
      description: "Group created",
      content: {
        "application/json": {
          schema: successResponseSchema(groupItemSchema, {
            messageExample: messages.success.group.created,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.create",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.leagueEdition.notFound),
        },
      },
    },
    "409": {
      description:
        "League is FINISHED, format is not grouped, single-group limit, " +
        "or duplicate group name",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}/groups/{groupId}",
  tags: ["Admin - League Groups"],
  summary: "Update a group (admin)",
  request: {
    params: groupParamSchema,
    body: {
      content: { "application/json": { schema: updateGroupSchema } },
    },
  },
  responses: {
    "200": {
      description: "Group updated",
      content: {
        "application/json": {
          schema: successResponseSchema(groupItemSchema, {
            messageExample: messages.success.group.updated,
          }),
        },
      },
    },
    "400": {
      description: "Validation error",
      content: { "application/json": { schema: badRequestError } },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.update",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League or group not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.group.notFound),
        },
      },
    },
    "409": {
      description: "League is FINISHED or duplicate group name",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/groups/{groupId}",
  tags: ["Admin - League Groups"],
  summary: "Delete a group (admin)",
  description:
    "Teams of the deleted group become unassigned. Blocked when the group has games.",
  request: { params: groupParamSchema },
  responses: {
    "200": {
      description: "Group deleted",
      content: {
        "application/json": {
          schema: successResponseSchema(deleteGroupSchema, {
            messageExample: messages.success.group.deleted,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.delete",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League or group not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.group.notFound),
        },
      },
    },
    "409": {
      description: "League is FINISHED or the group has games (`group.hasGames`)",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/admin/league-editions/{editionId}/groups/{groupId}/teams/{leagueTeamId}",
  tags: ["Admin - League Groups"],
  summary: "Assign or move a team to a group (admin)",
  description:
    "Idempotent: assigning a team that is already in the group returns the " +
    "same summary. Moving between groups is a single request.",
  request: { params: groupTeamParamSchema },
  responses: {
    "200": {
      description: "Team assigned",
      content: {
        "application/json": {
          schema: successResponseSchema(placementSchema, {
            messageExample: messages.success.group.teamAssigned,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.update",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League, group, or league team not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.leagueTeam.notFound),
        },
      },
    },
    "409": {
      description:
        "League is FINISHED, the placement actually changes and the target " +
        "or source group has games (`group.hasGames`; an idempotent " +
        "re-assign to the same group is not blocked), or concurrent " +
        "assignment conflict",
      content: { "application/json": { schema: conflictError } },
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/admin/league-editions/{editionId}/groups/{groupId}/teams/{leagueTeamId}",
  tags: ["Admin - League Groups"],
  summary: "Remove a team from a group (admin)",
  request: { params: groupTeamParamSchema },
  responses: {
    "200": {
      description: "Team removed from group",
      content: {
        "application/json": {
          schema: successResponseSchema(placementSchema, {
            messageExample: messages.success.group.teamRemoved,
          }),
        },
      },
    },
    "401": {
      description: "Missing or invalid access token",
      content: { "application/json": { schema: unauthorizedError } },
    },
    "403": {
      description: "Missing permission: groups.update",
      content: { "application/json": { schema: forbiddenError } },
    },
    "404": {
      description: "League, group, or team membership not found",
      content: {
        "application/json": {
          schema: notFoundError(messages.error.group.teamNotInGroup),
        },
      },
    },
    "409": {
      description: "League is FINISHED or the group has games (`group.hasGames`)",
      content: { "application/json": { schema: conflictError } },
    },
  },
});
