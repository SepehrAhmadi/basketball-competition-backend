import { z } from "zod";
import { idParamSchema } from "../../shared/schemas.validation.ts";

const booleanQuery = z.preprocess((val) => {
  if (val === "true" || val === true) return true;
  if (val === "false" || val === false) return false;
  return undefined;
}, z.boolean().optional());

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: booleanQuery,
});

export const notificationIdParamSchema = idParamSchema;

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export default {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
};
