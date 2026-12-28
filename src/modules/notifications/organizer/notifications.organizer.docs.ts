import { registry } from "../../../swagger/registry.ts";
import {
  errorResponseSchema,
  successResponseSchema,
} from "../../../swagger/helpers.ts";
import { organizerIdHeaderSchema } from "../../../shared/schemas.validation.ts";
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

const TAG = "Organizer - Notifications";

registry.registerPath({
  method: "get",
  path: "/organizer/notifications",
  tags: [TAG],
  summary: "List organizer workspace notifications (tenant & permission filtered)",
  request: {
    headers: organizerIdHeaderSchema,
    query: listNotificationsQuerySchema,
  },
  responses: {
    200: {
      description: "Permitted organizer notifications fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationsListDataSchema),
        },
      },
    },
    400: {
      description: "Invalid query or missing X-Organizer-Id header",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
    403: {
      description: "Forbidden (organizer membership required)",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/organizer/notifications/unread-count",
  tags: [TAG],
  summary: "Get unread organizer notifications count",
  request: { headers: organizerIdHeaderSchema },
  responses: {
    200: {
      description: "Unread notifications count fetched",
      content: {
        "application/json": {
          schema: successResponseSchema(unreadCountDataSchema),
        },
      },
    },
    400: {
      description: "Invalid or missing X-Organizer-Id header",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
    403: {
      description: "Forbidden (organizer membership required)",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/notifications/read-all",
  tags: [TAG],
  summary: "Mark all permitted organizer notifications as read",
  request: { headers: organizerIdHeaderSchema },
  responses: {
    200: {
      description: "Marked notifications count",
      content: {
        "application/json": {
          schema: successResponseSchema(markAllReadDataSchema),
        },
      },
    },
    400: {
      description: "Invalid or missing X-Organizer-Id header",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
    403: {
      description: "Forbidden (organizer membership required)",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/organizer/notifications/{id}/read",
  tags: [TAG],
  summary: "Mark an organizer notification as read",
  request: {
    headers: organizerIdHeaderSchema,
    params: notificationIdParamSchema,
  },
  responses: {
    200: {
      description: "Notification marked as read",
      content: {
        "application/json": {
          schema: successResponseSchema(notificationItemSchema),
        },
      },
    },
    400: {
      description: "Invalid notification ID or missing X-Organizer-Id header",
      content: { "application/json": { schema: errorResponseSchema(400) } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: errorResponseSchema(401) } },
    },
    403: {
      description: "Forbidden (organizer membership required)",
      content: { "application/json": { schema: errorResponseSchema(403) } },
    },
    404: {
      description: "Notification not found",
      content: { "application/json": { schema: errorResponseSchema(404) } },
    },
  },
});
