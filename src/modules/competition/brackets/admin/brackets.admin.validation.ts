import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { messages } from "../../../../language/message.ts";
import { editionIdParamSchema } from "../../../../shared/schemas.validation.ts";
import {
  BRACKET_SLOT_VALUES,
  BRACKET_STATUS_VALUES,
  isValidBestOf,
} from "../lib/brackets.rules.ts";

export { editionIdParamSchema };

export const roundNumberParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  roundNumber: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .min(1)
    .max(16)
    .openapi({ example: 1 }),
});

const bestOfField = z
  .number({ invalid_type_error: messages.error.bracket.bestOfInvalid })
  .int(messages.error.bracket.bestOfInvalid)
  .refine(isValidBestOf, messages.error.bracket.bestOfInvalid)
  .openapi({ example: 3, description: "Allowed values: 1, 3, 5, 7" });

export const createBracketSchema = z
  .object({
    defaultBestOf: bestOfField.optional(),
    roundBestOf: z
      .record(
        z.string().regex(/^[1-9]\d*$/, messages.error.bracket.roundNotFound),
        bestOfField,
      )
      .optional()
      .openapi({ example: { "1": 1, "2": 3 } }),
    seeds: z
      .array(
        z.coerce
          .number({ invalid_type_error: "The value must be a number" })
          .int()
          .positive(),
      )
      .min(2)
      .optional()
      .openapi({
        example: [10, 11, 12, 13],
        description:
          "Required and allowed only for KNOCKOUT_ONLY editions (ordered leagueTeamIds from seed 1 to N).",
      }),
  })
  .strict();

export const updateRoundBestOfSchema = z
  .object({
    bestOf: bestOfField,
  })
  .strict();

const swapSlotTargetSchema = z
  .object({
    seriesId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive()
      .openapi({ example: 1 }),
    slot: z.enum(BRACKET_SLOT_VALUES).openapi({ example: "A" }),
  })
  .strict();

export const swapBracketSlotsSchema = z
  .object({
    first: swapSlotTargetSchema,
    second: swapSlotTargetSchema,
  })
  .strict();

export const updateBracketStatusSchema = z
  .object({
    status: z.enum(BRACKET_STATUS_VALUES).openapi({ example: "PUBLISHED" }),
  })
  .strict();

export default {
  editionIdParamSchema,
  roundNumberParamSchema,
  createBracketSchema,
  updateRoundBestOfSchema,
  swapBracketSlotsSchema,
  updateBracketStatusSchema,
};
