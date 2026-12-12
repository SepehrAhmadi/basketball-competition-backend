import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { gameIdParamSchema } from "../player-stats.validation.ts";
import { MAX_ON_COURT_PLAYERS, STAT_EVENT_TYPES } from "../lib/stats.rules.ts";

export { gameIdParamSchema };

const positiveInt = z.coerce
  .number({ invalid_type_error: "The value must be a number" })
  .int()
  .positive();

const statCounter = z.coerce
  .number({ invalid_type_error: "The value must be a number" })
  .int()
  .min(0)
  .max(200);

export const eventIdParamSchema = gameIdParamSchema.extend({
  eventId: positiveInt.openapi({ example: 15 }),
});

export const updateLineupSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("SET_STARTERS"),
      leagueTeamId: positiveInt.openapi({ example: 11 }),
      memberIds: z
        .array(positiveInt)
        .min(1)
        .max(MAX_ON_COURT_PLAYERS)
        .refine((ids) => new Set(ids).size === ids.length, {
          message: messages.error.scoresheet.playerNotInGame,
        })
        .openapi({ example: [21, 22, 23, 24, 25] }),
    })
    .strict(),
  z
    .object({
      mode: z.literal("SUBSTITUTE"),
      leagueTeamId: positiveInt.openapi({ example: 11 }),
      outMemberId: positiveInt.nullable().optional().openapi({ example: 21 }),
      inMemberId: positiveInt.openapi({ example: 26 }),
    })
    .strict(),
]);

export const updatePeriodSchema = z
  .object({
    period: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .min(1)
      .max(20)
      .openapi({ example: 2 }),
  })
  .strict();

export const recordEventSchema = z
  .object({
    leagueTeamMemberId: positiveInt.openapi({ example: 21 }),
    eventType: z.enum(STAT_EVENT_TYPES).openapi({ example: "THREE_PT_MADE" }),
  })
  .strict();

export const finishScoresheetSchema = z
  .object({
    resultNote: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .openapi({ example: null }),
  })
  .strict();

const manualStatRowSchema = z
  .object({
    leagueTeamMemberId: positiveInt.openapi({ example: 21 }),
    isStarter: z.boolean().optional().openapi({ example: true }),
    fg2m: statCounter.openapi({ example: 4 }),
    fg2a: statCounter.openapi({ example: 7 }),
    fg3m: statCounter.openapi({ example: 3 }),
    fg3a: statCounter.openapi({ example: 6 }),
    ftm: statCounter.openapi({ example: 1 }),
    fta: statCounter.openapi({ example: 2 }),
    orb: statCounter.openapi({ example: 1 }),
    drb: statCounter.openapi({ example: 4 }),
    ast: statCounter.openapi({ example: 4 }),
    stl: statCounter.openapi({ example: 2 }),
    blk: statCounter.openapi({ example: 0 }),
    tov: statCounter.openapi({ example: 1 }),
    pf: statCounter.openapi({ example: 2 }),
  })
  .strict()
  .refine((r) => r.fg2m <= r.fg2a && r.fg3m <= r.fg3a && r.ftm <= r.fta, {
    message: "Made shots cannot exceed attempted shots.",
  });

export const saveManualStatsSchema = z
  .object({
    stats: z
      .array(manualStatRowSchema)
      .max(60)
      .refine(
        (rows) =>
          new Set(rows.map((r) => r.leagueTeamMemberId)).size === rows.length,
        { message: "Duplicate player in stats payload." },
      ),
  })
  .strict();

export default {
  gameIdParamSchema,
  eventIdParamSchema,
  updateLineupSchema,
  updatePeriodSchema,
  recordEventSchema,
  finishScoresheetSchema,
  saveManualStatsSchema,
};
