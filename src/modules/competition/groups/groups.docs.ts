import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { editionIdParamSchema } from "./admin/groups.admin.validation.ts";
import { standingRowSchema } from "../standings/standings.docs.ts";

const publicGroupTeamSchema = z
  .object({
    leagueTeamId: z.number().openapi({ example: 11 }),
    team: z.object({
      id: z.number().openapi({ example: 5 }),
      name: z.string().openapi({ example: "ÃƒËœÃ‚Â¹Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¨" }),
      logoUrl: z.string().nullable().openapi({ example: null }),
    }),
    organization: z
      .object({
        id: z.number().openapi({ example: 2 }),
        name: z.string().openapi({ example: "ÃƒËœÃ‚Â¨ÃƒËœÃ‚Â§ÃƒËœÃ‚Â´ÃƒÅ¡Ã‚Â¯ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Â¡ ÃƒËœÃ‚Â¹Ãƒâ„¢Ã¢â‚¬Å¡ÃƒËœÃ‚Â§ÃƒËœÃ‚Â¨" }),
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
  .openapi("PublicGroupTeam");

const publicGroupSchema = z
  .object({
    id: z.number().openapi({ example: 3 }),
    name: z.string().openapi({ example: "ÃƒÅ¡Ã‚Â¯ÃƒËœÃ‚Â±Ãƒâ„¢Ã‹â€ Ãƒâ„¢Ã¢â‚¬Â¡ ÃƒËœÃ‚Â§Ãƒâ„¢Ã¢â‚¬Å¾Ãƒâ„¢Ã‚Â" }),
    qualifiers: z.number().nullable().openapi({ example: 2 }),
    teams: z.array(publicGroupTeamSchema),
    standings: z.array(standingRowSchema).openapi({
      description:
        "Computed table ordered by rank, never stored. Table points come from " +
        "the league row; only FINISHED games count. Tiebreak chain: table points, " +
        "head-to-head points, head-to-head difference, overall difference, " +
        "pointsFor, then lower leagueTeamId.",
    }),
  })
  .openapi("PublicGroup");

const publicGroupsSchema = z
  .object({
    format: z.string().nullable().openapi({ example: "GROUPS_KNOCKOUT" }),
    groups: z.array(publicGroupSchema),
  })
  .openapi("PublicGroupsList");

registry.registerPath({
  method: "get",
  path: "/league-editions/{editionId}/groups",
  tags: ["League Groups"],
  summary: "List groups of a league (public)",
  description:
    "Shown only when the format is a group format and at least one group " +
    "exists; otherwise `groups` is `[]`. Each group carries its computed " +
    "standings table ordered by rank. No admin-only data is exposed. " +
    "Public endpoint. A Bearer token is optional.",
  security: [],
  request: { params: editionIdParamSchema },
  responses: {
    "200": {
      description: "Groups fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(publicGroupsSchema, {
            messageExample: messages.success.group.publicList,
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
