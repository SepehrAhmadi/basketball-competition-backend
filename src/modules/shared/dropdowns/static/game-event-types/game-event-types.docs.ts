import { z } from "zod";
import { registry } from "../../../../../swagger/registry.ts";
import { successResponseSchema } from "../../../../../swagger/helpers.ts";
import { messages } from "../../../../../language/message.ts";

const gameEventTypeEnum = z
  .enum([
    "TWO_PT_MADE",
    "TWO_PT_MISS",
    "THREE_PT_MADE",
    "THREE_PT_MISS",
    "FT_MADE",
    "FT_MISS",
    "OFF_REBOUND",
    "DEF_REBOUND",
    "ASSIST",
    "STEAL",
    "BLOCK",
    "TURNOVER",
    "PERSONAL_FOUL",
    "SUB_IN",
    "SUB_OUT",
  ])
  .openapi("GameEventTypeValue");

const gameEventGroupEnum = z
  .enum(["SCORING", "REBOUND", "PLAYMAKING", "NEGATIVE", "SUBSTITUTION"])
  .openapi("GameEventGroupValue");

const eventTypeItemSchema = z
  .object({
    value: gameEventTypeEnum,
    label: z.string().openapi({ example: "+2 موفق" }),
    group: gameEventGroupEnum,
    isAction: z.boolean().openapi({ example: true }),
  })
  .openapi("GameEventTypeItem");

const gameEventTypesDataSchema = z.object({
  eventTypes: z.array(eventTypeItemSchema),
});

registry.registerPath({
  method: "get",
  path: "/dropdown/game-event-types",
  tags: ["Dropdowns"],
  summary: "Get all basketball scoresheet event types with Persian labels",
  description:
    "Returns all GameEventType enum values with Persian labels, logical groups, and an `isAction` flag indicating recordable stat buttons.",
  security: [],
  responses: {
    "200": {
      description: "List of game event types",
      content: {
        "application/json": {
          schema: successResponseSchema(gameEventTypesDataSchema, {
            messageExample: messages.success.gameEventTypes.fetched,
          }),
        },
      },
    },
  },
});
