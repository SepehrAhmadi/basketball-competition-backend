import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../../shared/schemas.validation.ts";

export const publicUserScopeQuerySchema = z.object({
  seasonId: z.coerce.number().int().positive().optional(),
  ageCategoryId: z.coerce.number().int().positive().optional(),
  seriesId: z.coerce.number().int().positive().optional(),
  editionId: z.coerce.number().int().positive().optional(),
});

export const publicUserGameLogQuerySchema = paginationQuerySchema.merge(
  publicUserScopeQuerySchema,
);

export type PublicUserScopeQuery = z.infer<typeof publicUserScopeQuerySchema>;
export type PublicUserGameLogQuery = z.infer<
  typeof publicUserGameLogQuerySchema
>;

export default {
  publicUserScopeQuerySchema,
  publicUserGameLogQuerySchema,
};
