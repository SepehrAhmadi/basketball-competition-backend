import { z } from "zod";
import { registry } from "../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../swagger/helpers.ts";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from "./notifications.validation.ts";

export const notificationItemSchema = z.object({
  id: z.number().int(),
  scope: z.enum(["USER", "ADMIN"]),
  type: z.string(),
  action: z.string(),
  requiredPermission: z.string().nullable(),
  actorUserId: z.number().int().nullable(),
  actorName: z.string().nullable(),
  entityType: z.string().nullable(),
  entityId: z.number().int().nullable(),
  title: z.string(),
  message: z.string(),
  metadata: z.record(z.unknown()).nullable(),
  isRead: z.boolean(),
  createdAt: z.string(),
});

export const notificationsListDataSchema = z.object({
  items: z.array(notificationItemSchema),
  total: z.number().int(),
  unreadCount: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});

export const unreadCountDataSchema = z.object({
  unreadCount: z.number().int(),
});

export const markAllReadDataSchema = z.object({
  markedCount: z.number().int(),
});

const TAG = "Notifications";

registry.registerPath({
  method: "get",
  path: "/notifications",
  tags: [TAG],
  summary: "دریافت لیست اعلان‌های شخصی کاربر",
  request: { query: listNotificationsQuerySchema },
  responses: {
    200: {
      description: "لیست اعلان‌های کاربر",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationsListDataSchema),
        },
      },
    },
    401: {
      description: "عدم احراز هویت",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/notifications/unread-count",
  tags: [TAG],
  summary: "تعداد اعلان‌های خوانده‌نشده کاربر",
  responses: {
    200: {
      description: "تعداد اعلان‌های خوانده‌نشده",
      content: {
        "application/json": {
          schema: successResponseSchema(unreadCountDataSchema),
        },
      },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/notifications/read-all",
  tags: [TAG],
  summary: "خواندن همه اعلان‌های کاربر",
  responses: {
    200: {
      description: "تعداد اعلان‌های خوانده‌شده",
      content: {
        "application/json": {
          schema: successResponseSchema(markAllReadDataSchema),
        },
      },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/notifications/{id}/read",
  tags: [TAG],
  summary: "علامت‌گذاری یک اعلان به عنوان خوانده‌شده",
  request: { params: notificationIdParamSchema },
  responses: {
    200: {
      description: "اعلان خوانده‌شده",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationItemSchema),
        },
      },
    },
    404: {
      description: "اعلان یافت نشد",
      content: { "application/json": { schema: errorResponseSchema(404) } },
    },
  },
});
