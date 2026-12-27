import "../../../../swagger/zod-extend.ts";
import { z } from "zod";
import { paginationQuerySchema } from "../../../../shared/schemas.validation.ts";
import { jalaliToGregorian } from "../../../../utils/date.util.ts";

export const SENT_REQUEST_TYPE_VALUES = [
  "ALL",
  "TEAM_INVITE",
  "LEAGUE_REGISTRATION",
] as const;

export const SENT_REQUEST_STATUS_VALUES = [
  "PENDING",
  "ACCEPTED",
  "APPROVED",
  "REJECTED",
  "CANCELED",
  "EXPIRED",
] as const;

const jalaliDateQueryField = z
  .string()
  .refine(
    (value) => {
      try {
        jalaliToGregorian(value);
        return true;
      } catch {
        return false;
      }
    },
    "Date must be a valid Jalali date in YYYY/MM/DD format.",
  )
  .optional()
  .openapi({ example: "1404/06/01" });

export const sentFeedQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(["ALL", "MINE"]).default("ALL"),
  type: z.enum(SENT_REQUEST_TYPE_VALUES).optional(),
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
  status: z.enum(SENT_REQUEST_STATUS_VALUES).optional(),
  fromDate: jalaliDateQueryField,
  toDate: jalaliDateQueryField,
});

export default {
  sentFeedQuerySchema,
};
