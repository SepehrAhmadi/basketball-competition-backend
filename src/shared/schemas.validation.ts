// Must run before this file's schema definitions call .openapi() — this module
// is imported by route files that may bypass server.ts (e.g. tests).
import "../swagger/zod-extend.ts";
import { z } from "zod";
import { normalizePersianText } from "../utils/persian.util.ts";

export const optionalSearchSchema = z
  .string()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    const normalized = normalizePersianText(value);
    return normalized.length ? normalized : undefined;
  });

// Reused by every module's GET /:id / PUT /:id / DELETE /:id routes.
export const idParamSchema = z.object({
  id: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

// Reused by league-edition and competition routes taking /:editionId.
export const editionIdParamSchema = z.object({
  editionId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

// Reused by Swagger docs for every /organizer/* route requiring workspace context.
export const organizerIdHeaderSchema = z.object({
  "x-organizer-id": z.string().openapi({
    example: "1",
    description: "Active organizer workspace ID (positive integer).",
  }),
});

// Base pagination query params, reused/extended by every list endpoint.
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// Generic paginated list envelope, reused by every module's list schema.
export function paginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number().openapi({ example: 42 }),
    page: z.number().openapi({ example: 1 }),
    pageSize: z.number().openapi({ example: 20 }),
  });
}
