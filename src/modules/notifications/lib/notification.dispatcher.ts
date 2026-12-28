import prisma from "../../../config/db.config.ts";
import { createModuleLogger } from "../../../logger/logger.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";

const notificationLogger = createModuleLogger("notifications");
import type { Permission } from "../../../shared/permissions/legacy.permissions.ts";
import type { OrganizerPermission } from "../../../shared/permissions/organizer.permissions.ts";
import type { PlatformPermission } from "../../../shared/permissions/platform.permissions.ts";
import {
  emitAdminNotification,
  emitOrganizerNotification,
  emitPlatformAdminNotification,
  emitUserNotification,
} from "../../../realtime/notification.emitter.ts";
import type { NotificationPayload } from "../../../realtime/realtime.types.ts";
import { toNotificationPayload } from "./notification.mapper.ts";
import {
  ADMIN_NOTIFICATION_TEMPLATES,
  ORGANIZER_NOTIFICATION_TEMPLATES,
  USER_NOTIFICATION_TEMPLATES,
  type AdminNotificationType,
  type AdminTemplateParams,
  type OrganizerNotificationType,
  type OrganizerTemplateParams,
  type UserNotificationType,
  type UserTemplateParams,
} from "./notification.templates.ts";

export type NotificationChannelName = "in_app" | "push" | "sms";

export interface NotificationDeliveryContext {
  templateKey?: string;
  templateParams?: Record<string, unknown>;
  channels?: readonly NotificationChannelName[];
  smsTemplate?: string;
}

/**
 * Pluggable delivery channel abstraction.
 * Today only the Socket.IO channel is registered; future channels such as
 * PWA Web Push or SMS can be registered here without modifying any domain service.
 */
export interface NotificationDeliveryChannel {
  readonly name: string;
  readonly channelType?: NotificationChannelName;
  sendUser?(
    userId: number,
    payload: NotificationPayload,
    context?: NotificationDeliveryContext,
  ): void | Promise<void>;
  sendAdmin?(
    requiredPermission: Permission,
    payload: NotificationPayload,
    context?: NotificationDeliveryContext,
  ): void | Promise<void>;
  sendOrganizer?(
    organizerId: number,
    requiredPermission: OrganizerPermission,
    payload: NotificationPayload,
    context?: NotificationDeliveryContext,
  ): void | Promise<void>;
  sendPlatformAdmin?(
    requiredPermission: PlatformPermission,
    payload: NotificationPayload,
    context?: NotificationDeliveryContext,
  ): void | Promise<void>;
}

const socketDeliveryChannel: NotificationDeliveryChannel = {
  name: "socket.io",
  channelType: "in_app",
  sendUser(userId, payload) {
    emitUserNotification(userId, payload);
  },
  sendAdmin(requiredPermission, payload) {
    emitAdminNotification(requiredPermission, payload);
  },
  sendOrganizer(organizerId, requiredPermission, payload) {
    emitOrganizerNotification(organizerId, requiredPermission, payload);
  },
  sendPlatformAdmin(requiredPermission, payload) {
    emitPlatformAdminNotification(requiredPermission, payload);
  },
};

const deliveryChannels: NotificationDeliveryChannel[] = [socketDeliveryChannel];

export function registerNotificationChannel(
  channel: NotificationDeliveryChannel,
): () => void {
  deliveryChannels.push(channel);
  return () => {
    const idx = deliveryChannels.indexOf(channel);
    if (idx !== -1) deliveryChannels.splice(idx, 1);
  };
}

export type NotificationAction =
  | "create"
  | "update"
  | "delete"
  | "restore"
  | "status_change"
  | "result"
  | "permission_change"
  | "password_reset"
  | "invite"
  | "accept"
  | "reject"
  | "cancel";

export interface AdminNotificationInput {
  requiredPermission: Permission;
  actorUserId?: number | null;
  type: string;
  action: NotificationAction;
  entityType?: string | null;
  entityId?: number | null;
  title: string;
  message: string;
  metadata?: Record<string, unknown> | null;
  deliveryContext?: NotificationDeliveryContext;
}

export interface OrganizerNotificationInput {
  organizerId: number;
  requiredPermission: OrganizerPermission;
  actorUserId?: number | null;
  type: string;
  action: NotificationAction;
  entityType?: string | null;
  entityId?: number | null;
  title: string;
  message: string;
  metadata?: Record<string, unknown> | null;
  deliveryContext?: NotificationDeliveryContext;
}

export interface PlatformAdminNotificationInput {
  requiredPermission: PlatformPermission;
  actorUserId?: number | null;
  type: string;
  action: NotificationAction;
  entityType?: string | null;
  entityId?: number | null;
  title: string;
  message: string;
  metadata?: Record<string, unknown> | null;
  deliveryContext?: NotificationDeliveryContext;
}

export interface UserNotificationInput {
  recipientUserIds: readonly number[];
  actorUserId?: number | null;
  type: string;
  action: NotificationAction;
  entityType?: string | null;
  entityId?: number | null;
  title: string;
  message: string;
  metadata?: Record<string, unknown> | null;
  deliveryContext?: NotificationDeliveryContext;
}

export function isChannelAllowed(
  channel: NotificationDeliveryChannel,
  allowedChannels?: readonly NotificationChannelName[],
): boolean {
  if (!allowedChannels || allowedChannels.length === 0) return true;
  if (!channel.channelType) return true;
  return allowedChannels.includes(channel.channelType);
}

export async function dispatchToChannels(
  fn: (channel: NotificationDeliveryChannel) => void | Promise<void>,
  allowedChannels?: readonly NotificationChannelName[],
): Promise<void> {
  const targets = deliveryChannels.filter((ch) =>
    isChannelAllowed(ch, allowedChannels),
  );
  if (targets.length === 0) return;

  const results = await Promise.allSettled(targets.map((ch) => Promise.resolve(fn(ch))));
  results.forEach((res, idx) => {
    if (res.status === "rejected") {
      notificationLogger.error(
        { err: res.reason, channel: targets[idx]?.name },
        "Notification channel delivery failed",
      );
    }
  });
}

/**
 * Persists a single permission-scoped admin notification and dispatches it to
 * all active delivery channels. Fail-safe: never throws to callers so domain
 * mutations are never rolled back by a notification error.
 */
export async function notifyAdmin(
  input: AdminNotificationInput,
): Promise<NotificationPayload | null> {
  try {
    const created = await prisma.notification.create({
      data: {
        scope: "ADMIN",
        recipientUserId: null,
        requiredPermission: input.requiredPermission,
        actorUserId: input.actorUserId ?? null,
        type: input.type,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        title: input.title,
        message: input.message,
        metadata: (input.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      },
      include: {
        actorUser: { select: { fullName: true } },
      },
    });

    const payload = toNotificationPayload(created, false);

    await dispatchToChannels(
      (ch) =>
        ch.sendAdmin?.(input.requiredPermission, payload, input.deliveryContext),
      input.deliveryContext?.channels,
    );

    return payload;
  } catch (err) {
    notificationLogger.error(
      { err, type: input.type },
      "notifyAdmin failed",
    );
    return null;
  }
}

/**
 * Persists personal notifications for each unique recipient user and dispatches
 * each one exclusively to that user's channels. Fail-safe.
 */
export async function notifyUsers(
  input: UserNotificationInput,
): Promise<NotificationPayload[]> {
  const uniqueIds = [
    ...new Set(
      input.recipientUserIds.filter(
        (id) => Number.isInteger(id) && id > 0,
      ),
    ),
  ];
  if (uniqueIds.length === 0) return [];

  try {
    const actor = input.actorUserId
      ? await prisma.user.findUnique({
          where: { id: input.actorUserId },
          select: { fullName: true },
        })
      : null;

    const payloads: NotificationPayload[] = [];

    for (const recipientUserId of uniqueIds) {
      try {
        const created = await prisma.notification.create({
          data: {
            scope: "USER",
            recipientUserId,
            requiredPermission: null,
            actorUserId: input.actorUserId ?? null,
            type: input.type,
            action: input.action,
            entityType: input.entityType ?? null,
            entityId: input.entityId ?? null,
            title: input.title,
            message: input.message,
            metadata: (input.metadata ?? undefined) as
              | Prisma.InputJsonValue
              | undefined,
          },
        });

        const payload = toNotificationPayload(
          { ...created, actorUser: actor },
          false,
        );
        payloads.push(payload);

        await dispatchToChannels(
          (ch) => ch.sendUser?.(recipientUserId, payload, input.deliveryContext),
          input.deliveryContext?.channels,
        );
      } catch (recipientErr) {
        notificationLogger.error(
          { err: recipientErr, type: input.type, recipientUserId },
          "notifyUsers recipient delivery failed",
        );
      }
    }

    return payloads;
  } catch (err) {
    notificationLogger.error(
      { err, type: input.type },
      "notifyUsers failed",
    );
    return [];
  }
}

export interface NotifyAdminEventOptions<K extends AdminNotificationType> {
  actorUserId?: number | null;
  entityId?: number | null;
  metadata?: Record<string, unknown> | null;
  params: AdminTemplateParams<K>;
}

/**
 * Type-safe template-based helper for emitting admin notifications.
 * Resolves `requiredPermission`, `action`, `entityType`, `title`, and `message`
 * from the central `ADMIN_NOTIFICATION_TEMPLATES` catalog.
 */
export async function notifyAdminEvent<K extends AdminNotificationType>(
  type: K,
  options: NotifyAdminEventOptions<K>,
): Promise<NotificationPayload | null> {
  const template = ADMIN_NOTIFICATION_TEMPLATES[type];
  const render = template.render as (
    params: AdminTemplateParams<K>,
  ) => { title: string; message: string };
  const { title, message } = render(options.params);

  return notifyAdmin({
    requiredPermission: template.requiredPermission,
    actorUserId: options.actorUserId,
    type,
    action: template.action,
    entityType: template.entityType,
    entityId: options.entityId,
    title,
    message,
    metadata: options.metadata,
    deliveryContext: {
      templateKey: type,
      templateParams: (options.params ?? {}) as Record<string, unknown>,
    },
  });
}

/**
 * Persists a single tenant-scoped organizer notification and dispatches it to
 * all active delivery channels. Fail-safe.
 */
export async function notifyOrganizer(
  input: OrganizerNotificationInput,
): Promise<NotificationPayload | null> {
  try {
    const created = await prisma.notification.create({
      data: {
        scope: "ORGANIZER",
        organizerId: input.organizerId,
        recipientUserId: null,
        requiredPermission: input.requiredPermission,
        actorUserId: input.actorUserId ?? null,
        type: input.type,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        title: input.title,
        message: input.message,
        metadata: (input.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      },
      include: {
        actorUser: { select: { fullName: true } },
      },
    });

    const payload = toNotificationPayload(created, false);

    await dispatchToChannels(
      (ch) =>
        ch.sendOrganizer?.(
          input.organizerId,
          input.requiredPermission,
          payload,
          input.deliveryContext,
        ),
      input.deliveryContext?.channels,
    );

    return payload;
  } catch (err) {
    notificationLogger.error(
      { err, type: input.type, organizerId: input.organizerId },
      "notifyOrganizer failed",
    );
    return null;
  }
}

/**
 * Persists a single permission-scoped platform admin (`ops`) notification and
 * dispatches it to all active delivery channels. Fail-safe.
 */
export async function notifyPlatformAdmin(
  input: PlatformAdminNotificationInput,
): Promise<NotificationPayload | null> {
  try {
    const created = await prisma.notification.create({
      data: {
        scope: "PLATFORM_ADMIN",
        organizerId: null,
        recipientUserId: null,
        requiredPermission: input.requiredPermission,
        actorUserId: input.actorUserId ?? null,
        type: input.type,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        title: input.title,
        message: input.message,
        metadata: (input.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
      },
      include: {
        actorUser: { select: { fullName: true } },
      },
    });

    const payload = toNotificationPayload(created, false);

    await dispatchToChannels(
      (ch) =>
        ch.sendPlatformAdmin?.(
          input.requiredPermission,
          payload,
          input.deliveryContext,
        ),
      input.deliveryContext?.channels,
    );

    return payload;
  } catch (err) {
    notificationLogger.error(
      { err, type: input.type },
      "notifyPlatformAdmin failed",
    );
    return null;
  }
}

export interface NotifyOrganizerEventOptions<
  K extends OrganizerNotificationType,
> {
  actorUserId?: number | null;
  entityId?: number | null;
  metadata?: Record<string, unknown> | null;
  params: OrganizerTemplateParams<K>;
}

/**
 * Type-safe template-based helper for emitting tenant-scoped organizer notifications.
 */
export async function notifyOrganizerEvent<K extends OrganizerNotificationType>(
  organizerId: number,
  type: K,
  options: NotifyOrganizerEventOptions<K>,
): Promise<NotificationPayload | null> {
  const template = ORGANIZER_NOTIFICATION_TEMPLATES[type];
  const render = template.render as (
    params: OrganizerTemplateParams<K>,
  ) => { title: string; message: string };
  const { title, message } = render(options.params);

  return notifyOrganizer({
    organizerId,
    requiredPermission: template.requiredPermission,
    actorUserId: options.actorUserId,
    type,
    action: template.action,
    entityType: template.entityType,
    entityId: options.entityId,
    title,
    message,
    metadata: options.metadata,
    deliveryContext: {
      templateKey: type,
      templateParams: (options.params ?? {}) as Record<string, unknown>,
    },
  });
}

export interface NotifyUserEventOptions<K extends UserNotificationType> {
  recipientUserIds: readonly number[];
  actorUserId?: number | null;
  entityId?: number | null;
  metadata?: Record<string, unknown> | null;
  params: UserTemplateParams<K>;
}

/**
 * Type-safe template-based helper for emitting personal user notifications.
 */
export async function notifyUserEvent<K extends UserNotificationType>(
  type: K,
  options: NotifyUserEventOptions<K>,
): Promise<NotificationPayload[]> {
  const template = USER_NOTIFICATION_TEMPLATES[type];
  const render = template.render as (
    params: UserTemplateParams<K>,
  ) => { title: string; message: string };
  const { title, message } = render(options.params);

  const templateMeta = template as {
    readonly channels?: readonly NotificationChannelName[];
    readonly smsTemplate?: string;
  };

  return notifyUsers({
    recipientUserIds: options.recipientUserIds,
    actorUserId: options.actorUserId,
    type,
    action: template.action,
    entityType: template.entityType,
    entityId: options.entityId,
    title,
    message,
    metadata: options.metadata,
    deliveryContext: {
      templateKey: type,
      templateParams: (options.params ?? {}) as Record<string, unknown>,
      channels: templateMeta.channels,
      smsTemplate: templateMeta.smsTemplate,
    },
  });
}
