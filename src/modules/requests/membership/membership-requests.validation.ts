import "../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../shared/schemas.validation.ts";

export const MEMBERSHIP_REQUEST_STATUS_VALUES = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
] as const;

export const createRequestSchema = z
  .object({
    teamId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive(),
    seasonId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive(),
    userId: z.coerce
      .number({ invalid_type_error: "The value must be a number" })
      .int()
      .positive(),
    role: z.enum(["COACH", "PLAYER"]),
    jerseyNumber: z.coerce.number().int().min(0).max(99).optional(),
    isHeadCoach: z.boolean().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const incomingRequestsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(MEMBERSHIP_REQUEST_STATUS_VALUES).optional(),
});

export const sentRequestsQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(["ALL", "MINE"]).default("ALL"),
  organizationId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional(),
  teamId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional(),
  seasonId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional(),
  role: z.enum(["COACH", "PLAYER"]).optional(),
  status: z.enum(MEMBERSHIP_REQUEST_STATUS_VALUES).optional(),
});

export const requestIdParamSchema = z.object({
  requestId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .openapi({ example: 1 }),
});

export const rejectRequestSchema = z
  .object({
    responseNote: z.string().trim().max(500).optional(),
  })
  .strict();

export default {
  createRequestSchema,
  incomingRequestsQuerySchema,
  sentRequestsQuerySchema,
  requestIdParamSchema,
  rejectRequestSchema,
};
