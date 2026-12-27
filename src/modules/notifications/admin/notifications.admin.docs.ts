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
  summary: "List admin notifications (permission-filtered)",
  request: { query: listNotificationsQuerySchema },
  responses: {
    200: {
      description: "Permitted admin notifications fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationsListDataSchema),
        },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
    403: {
      description: "Forbidden (admin access required)",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/admin/notifications/unread-count",
  tags: [TAG],
  summary: "Get unread admin notifications count",
  responses: {
    200: {
      description: "Unread notifications count fetched",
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
  summary: "Mark all permitted admin notifications as read",
  responses: {
    200: {
      description: "Marked notifications count",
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
  summary: "Mark an admin notification as read",
  request: { params: notificationIdParamSchema },
  responses: {
    200: {
      description: "Notification marked as read",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationItemSchema),
        },
      },
    },
    404: {
      description: "Notification not found",
      content: { "application/json": { schema: errorResponseSchema(404) } },
    },
  },
});
