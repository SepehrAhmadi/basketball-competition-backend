// Must run before any schema below calls .openapi() — this file is imported
// directly by route files, which can bypass server.ts (e.g. tests).
import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { PLAYER_POSITION_ORDER } from "../../../shared/player-positions.ts";

export const playerPositionEnum = z.enum(PLAYER_POSITION_ORDER);

export const upsertPlayerSchema = z.object({
  height: z.number().positive().optional().openapi({ example: 190.5 }),
  positions: z
    .array(playerPositionEnum)
    .optional()
    .openapi({ example: ["PG", "SG"] }),
  photoUrl: z.string().optional().openapi({
    description: "Optional profile photo URL",
    example: "/uploads/photos/player-1.png",
  }),
});

export type UpsertPlayerInput = z.infer<typeof upsertPlayerSchema>;

export default { upsertPlayerSchema };
