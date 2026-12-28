import type { NotificationScope } from "../../../prisma/generated/prisma/enums.ts";
import type { NotificationPayload } from "../../../realtime/realtime.types.ts";

export interface NotificationRowWithActor {
  id: number;
  scope: NotificationScope;
  organizerId?: number | null;
  type: string;
  action: string;
  requiredPermission: string | null;
  actorUserId: number | null;
  entityType: string | null;
  entityId: number | null;
  title: string;
  message: string;
  metadata: unknown;
  createdAt: Date;
  actorUser?: { fullName: string } | null;
  reads?: { userId: number }[];
}

export function toNotificationPayload(
  row: NotificationRowWithActor,
  isReadOverride?: boolean,
): NotificationPayload {
  const isRead =
    isReadOverride !== undefined
      ? isReadOverride
      : Boolean(row.reads && row.reads.length > 0);

  return {
    id: row.id,
    scope: row.scope,
    organizerId: row.organizerId ?? null,
    type: row.type,
    action: row.action,
    requiredPermission: row.requiredPermission,
    actorUserId: row.actorUserId,
    actorName: row.actorUser?.fullName ?? null,
    entityType: row.entityType,
    entityId: row.entityId,
    title: row.title,
    message: row.message,
    metadata:
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    isRead,
    createdAt: row.createdAt.toISOString(),
  };
}
