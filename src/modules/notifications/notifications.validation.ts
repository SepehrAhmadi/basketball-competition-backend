import { z } from "zod";
import moment from "moment-jalaali";
import { idParamSchema } from "../../shared/schemas.validation.ts";

const booleanQuery = z.preprocess((val) => {
  if (val === "true" || val === true) return true;
  if (val === "false" || val === false) return false;
  return undefined;
}, z.boolean().optional());

const optionalJalaliDateQuery = z.preprocess(
  (val) => {
    if (typeof val !== "string" || val.trim() === "") return undefined;
    return val.trim();
  },
  z
    .string()
    .regex(/^\d{4}\/\d{2}\/\d{2}$/, "فرمت تاریخ نامعتبر است")
    .refine(
      (val) => moment(val, "jYYYY/jMM/jDD", true).isValid(),
      "تاریخ جلالی نامعتبر است",
    )
    .optional(),
);

export const listNotificationsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: booleanQuery,
    fromDate: optionalJalaliDateQuery,
    toDate: optionalJalaliDateQuery,
  })
  .superRefine((data, ctx) => {
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد",
        path: ["toDate"],
      });
    }
  });

export const notificationIdParamSchema = idParamSchema;

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export default {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
};
