import { z } from "zod";
import { messages } from "../../../language/message.ts";
import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../shared/schemas.validation.ts";

const dashboardGameItemSchema = z.object({
  gameId: z.number(),
  leagueEditionId: z.number(),
  status: z.string(),
  resultType: z.string().nullable(),
  scheduledDate: z.string().nullable(),
  scheduledTime: z.string().nullable(),
  homeScore: z.number().nullable(),
  awayScore: z.number().nullable(),
  homeTeam: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  awayTeam: z.object({
    id: z.number(),
    name: z.string(),
    logoUrl: z.string().nullable(),
  }),
  league: z.object({
    seriesId: z.number(),
    seriesName: z.string(),
    ageCategory: z.object({ id: z.number(), name: z.string() }),
    season: z.object({ id: z.number(), name: z.string() }),
  }),
});

const organizerDashboardSchema = z
  .object({
    activeSeason: z.object({ id: z.number(), name: z.string() }).nullable(),
    overview: z.object({
      activeOrganizationsCount: z.number(),
      activeTeamsCount: z.number(),
      activePlayersCount: z.number(),
      activeCoachesCount: z.number(),
      openEditionsCount: z.number(),
      registrationEditionsCount: z.number(),
      liveGamesCount: z.number(),
      finishedGamesInActiveSeason: z.number(),
    }),
    auditAlerts: z.object({
      finishedWithoutStatsCount: z.number(),
      scoreMismatchesCount: z.number(),
      overdueScheduledCount: z.number(),
      forfeitsCount: z.number(),
    }),
    todayGames: z.array(dashboardGameItemSchema),
    games: z.object({
      live: z.array(dashboardGameItemSchema),
      upcoming: z.array(dashboardGameItemSchema),
      finished: z.array(dashboardGameItemSchema),
    }),
  })
  .openapi("OrganizerDashboardReport");

registry.registerPath({
  method: "get",
  path: "/organizer/dashboard",
  tags: ["Organizer - Dashboard"],
  summary: "Get tenant-scoped organizer dashboard KPIs, audit alerts, and games",
  request: { headers: organizerIdHeaderSchema },
  responses: {
    "200": {
      description: "Organizer dashboard report fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(organizerDashboardSchema, {
            messageExample: messages.success.reports.dashboard,
          }),
        },
      },
    },
    "401": {
      description: "Unauthorized",
      content: {
        "application/json": { schema: errorResponseSchema(401, "Unauthorized") },
      },
    },
    "403": {
      description: "Forbidden",
      content: {
        "application/json": { schema: errorResponseSchema(403, "Forbidden") },
      },
    },
  },
});
