import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../../shared/schemas.validation.ts";

export const INCOMING_REQUEST_TYPE_VALUES = [
  "ALL",
  "TEAM_INVITE",
  "LEAGUE_REGISTRATION",
  "ORGANIZER_INVITE",
] as const;

export const INCOMING_REQUEST_STATUS_VALUES = [
  "PENDING",
  "ACCEPTED",
  "APPROVED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
] as const;

export const incomingFeedQuerySchema = paginationQuerySchema.extend({
  type: z.enum(INCOMING_REQUEST_TYPE_VALUES).optional(),
  organizationId: z.coerce
    .number({ invalid_type_error: "The value must be a number" })
    .int()
    .positive()
    .optional(),
  status: z.enum(INCOMING_REQUEST_STATUS_VALUES).optional(),
});

export default {
  incomingFeedQuerySchema,
};
