import "../../../swagger/zod-extend.ts";
import { z } from "zod";

export const gameIdParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
  gameId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export default { gameIdParamSchema };
