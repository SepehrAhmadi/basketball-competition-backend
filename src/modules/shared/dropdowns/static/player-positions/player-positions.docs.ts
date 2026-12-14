import { z } from "zod";
import { registry } from "../../../../../swagger/registry.ts";
import { successResponseSchema } from "../../../../../swagger/helpers.ts";
import { messages } from "../../../../../language/message.ts";
import { PLAYER_POSITION_ORDER } from "../../../../../shared/player-positions.ts";

// ---- response models ----
const playerPositionEnum = z
  .enum(PLAYER_POSITION_ORDER)
  .openapi("PlayerPositionValue");

const positionItemSchema = z
  .object({
    value: playerPositionEnum,
    label: z.string().openapi({ example: "PG" }),
  })
  .openapi("PlayerPositionItem");

const playerPositionsDataSchema = z.object({
  positions: z.array(positionItemSchema),
});

// ---- path registration ----
registry.registerPath({
  method: "get",
  path: "/dropdown/player-positions",
  tags: ["Dropdowns"],
  summary: "Get all basketball player positions",
  description:
    "Returns the list of standard basketball player positions (PG, SG, SF, PF, C), each with its enum value and display label. Intended for multi-select dropdown usage on the PWA.",
  security: [],
  responses: {
    "200": {
      description: "List of basketball player positions",
      content: {
        "application/json": {
          schema: successResponseSchema(playerPositionsDataSchema, {
            messageExample: messages.success.playerPositions.fetched,
          }),
        },
      },
    },
  },
});
