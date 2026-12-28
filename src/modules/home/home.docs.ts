import { z } from "zod";
import { messages } from "../../language/message.ts";
import { registry } from "../../swagger/registry.ts";
import { successResponseSchema } from "../../swagger/helpers.ts";
import { directoryOrganizationCardSchema } from "../directory/directory.docs.ts";
import { leagueEditionSchema } from "../leagues/editions/league-editions.docs.ts";
import { homeQuerySchema } from "./home.validation.ts";

const minimalGameTeamSchema = z.object({
  leagueTeamId: z.number(),
  teamId: z.number(),
  name: z.string(),
  logoUrl: z.string().nullable(),
});

const minimalGameSchema = z
  .object({
    id: z.number(),
    leagueEditionId: z.number(),
    status: z.string(),
    resultType: z.string().nullable(),
    scheduledDate: z.string().nullable(),
    scheduledTime: z.string().nullable(),
    currentPeriod: z.number().nullable(),
    homeScore: z.number().nullable(),
    awayScore: z.number().nullable(),
    winnerLeagueTeamId: z.number().nullable(),
    homeTeam: minimalGameTeamSchema,
    awayTeam: minimalGameTeamSchema,
    league: z.object({
      seriesId: z.number(),
      seriesName: z.string(),
      editionId: z.number(),
      ageCategory: z.object({ id: z.number(), name: z.string() }),
      season: z.object({ id: z.number(), name: z.string() }),
    }),
  })
  .openapi("MinimalGameCard");

const homeLeaderHighlightSchema = z.object({
  userId: z.number(),
  fullName: z.string(),
  photoUrl: z.string().nullable(),
  team: z
    .object({
      id: z.number(),
      name: z.string(),
      logoUrl: z.string().nullable(),
    })
    .nullable(),
  gamesPlayed: z.number(),
  value: z.number(),
});

const homeFeedSchema = z
  .object({
    myStatus: z
      .object({
        liveGame: minimalGameSchema.nullable(),
        nextGame: minimalGameSchema.nullable(),
        lastGame: minimalGameSchema
          .extend({
            myPlayerStats: z
              .object({
                points: z.number(),
                trb: z.number(),
                ast: z.number(),
                eff: z.number(),
              })
              .nullable(),
          })
          .nullable(),
      })
      .nullable(),
    liveGames: z.array(minimalGameSchema),
    upcomingGames: z.array(minimalGameSchema),
    recentResults: z.array(minimalGameSchema),
    topLeaders: z.object({
      season: z.object({ id: z.number(), name: z.string() }).nullable(),
      period: z
        .object({
          dateFrom: z.string().nullable(),
          dateTo: z.string().nullable(),
        })
        .nullable()
        .optional(),
      topEff: homeLeaderHighlightSchema.nullable(),
      topScorer: homeLeaderHighlightSchema.nullable(),
      topRebounder: homeLeaderHighlightSchema.nullable(),
      topAssister: homeLeaderHighlightSchema.nullable(),
    }),
    openRegistrations: z.array(leagueEditionSchema),
    featuredOrganizations: z.array(directoryOrganizationCardSchema),
  })
  .openapi("HomeFeed");

registry.registerPath({
  method: "get",
  path: "/home",
  tags: ["Home"],
  summary: "Get hybrid home feed (optional auth)",
  description:
    "Returns personalized `myStatus` when authenticated with active team/game activity (`null` otherwise), plus live games, 5 upcoming games, 5 recent results, period/season top leaders, open-registration leagues, and featured organizations. Supports optional `organizerId`, `province`, `city`, `dateFrom`, `dateTo`, and `seasonId` (requires `organizerId`).",
  security: [],
  request: { query: homeQuerySchema },
  responses: {
    "200": {
      description: "Home feed fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(homeFeedSchema, {
            messageExample: messages.success.home.fetched,
          }),
        },
      },
    },
  },
});
