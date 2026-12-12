import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from "../notifications.validation.ts";
import {
  markAllReadDataSchema,
  notificationItemSchema,
  notificationsListDataSchema,
  unreadCountDataSchema,
} from "../notifications.docs.ts";

const TAG = "Admin - Notifications";

registry.registerPath({
  method: "get",
  path: "/admin/notifications",
  tags: [TAG],
  summary: "دریافت لیست اعلان‌های ادمین (فیلترشده بر اساس دسترسی)",
  request: { query: listNotificationsQuerySchema },
  responses: {
    200: {
      description: "لیست اعلان‌های مجاز ادمین",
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
    403: {
      description: "عدم دسترسی ادمین",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/notifications/unread-count",
  tags: [TAG],
  summary: "تعداد اعلان‌های خوانده‌نشده ادمین",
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
  path: "/admin/notifications/read-all",
  tags: [TAG],
  summary: "خواندن همه اعلان‌های مجاز ادمین",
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
  path: "/admin/notifications/{id}/read",
  tags: [TAG],
  summary: "علامت‌گذاری یک اعلان ادمین به عنوان خوانده‌شده",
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
