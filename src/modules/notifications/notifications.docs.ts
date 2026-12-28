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
  scope: z.enum(["USER", "ADMIN", "ORGANIZER", "PLATFORM_ADMIN"]),
  organizerId: z.number().int().nullable(),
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
  summary: "List current user notifications",
  request: { query: listNotificationsQuerySchema },
  responses: {
    200: {
      description: "User notifications fetched",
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
  },
});

registry.registerPath({
  method: "get",
  path: "/notifications/unread-count",
  tags: [TAG],
  summary: "Get unread notifications count for current user",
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
  path: "/notifications/read-all",
  tags: [TAG],
  summary: "Mark all user notifications as read",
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
  path: "/notifications/{id}/read",
  tags: [TAG],
  summary: "Mark a user notification as read",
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
