import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { OrganizerContext } from "../../../authz/organizer-context.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { jalaliDateToTehranBoundary } from "../../../utils/date.util.ts";
import { toNotificationPayload } from "../lib/notification.mapper.ts";
import type { ListNotificationsQuery } from "../notifications.validation.ts";

/**
 * Resolves the DB filter for organizer notifications strictly scoped to the
 * active workspace (`organizerId`) and the member's live permissions:
 * - OWNER: all ORGANIZER notifications of this organizerId
 * - Staff: ORGANIZER notifications of this organizerId whose requiredPermission
 *   is in their expanded permissions AND created on or after memberCreatedAt.
 */
function buildOrganizerBaseWhere(
  ctx: OrganizerContext,
): Prisma.NotificationWhereInput | null {
  if (ctx.isOwner) {
    return {
      scope: "ORGANIZER",
      organizerId: ctx.organizerId,
    };
  }

  if (ctx.permissions.length === 0) {
    return null;
  }

  return {
    scope: "ORGANIZER",
    organizerId: ctx.organizerId,
    requiredPermission: { in: [...ctx.permissions] },
    createdAt: { gte: ctx.memberCreatedAt },
  };
}

async function listOrganizerNotifications(
  ctx: OrganizerContext,
  userId: number,
  query: ListNotificationsQuery,
) {
  const baseWhere = buildOrganizerBaseWhere(ctx);
  if (!baseWhere) {
    return {
      items: [],
      total: 0,
      unreadCount: 0,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  const createdAtFilter: Prisma.DateTimeFilter = {
    ...(baseWhere.createdAt && typeof baseWhere.createdAt === "object"
      ? (baseWhere.createdAt as Prisma.DateTimeFilter)
      : {}),
  };
  if (query.fromDate) {
    const start = jalaliDateToTehranBoundary(query.fromDate, "start");
    if (!createdAtFilter.gte || start > new Date(createdAtFilter.gte)) {
      createdAtFilter.gte = start;
    }
  }
  if (query.toDate) {
    createdAtFilter.lte = jalaliDateToTehranBoundary(query.toDate, "end");
  }

  const scopedWhere: Prisma.NotificationWhereInput = {
    ...baseWhere,
    ...(Object.keys(createdAtFilter).length > 0
      ? { createdAt: createdAtFilter }
      : {}),
  };

  const unreadWhere: Prisma.NotificationWhereInput = {
    ...scopedWhere,
    reads: { none: { userId } },
  };
  const listWhere = query.unreadOnly ? unreadWhere : scopedWhere;

  const [rows, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: listWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        actorUser: { select: { fullName: true } },
        reads: {
          where: { userId },
          select: { userId: true },
        },
      },
    }),
    prisma.notification.count({ where: listWhere }),
    prisma.notification.count({ where: unreadWhere }),
  ]);

  return {
    items: rows.map((row) => toNotificationPayload(row)),
    total,
    unreadCount,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getOrganizerUnreadCount(
  ctx: OrganizerContext,
  userId: number,
) {
  const baseWhere = buildOrganizerBaseWhere(ctx);
  if (!baseWhere) return { unreadCount: 0 };

  const unreadCount = await prisma.notification.count({
    where: {
      ...baseWhere,
      reads: { none: { userId } },
    },
  });
  return { unreadCount };
}

async function markOrganizerNotificationRead(
  ctx: OrganizerContext,
  userId: number,
  notificationId: number,
) {
  const baseWhere = buildOrganizerBaseWhere(ctx);
  if (!baseWhere) {
    throw new AppError(404, messages.error.notification.notFound);
  }

  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      ...baseWhere,
    },
    include: {
      actorUser: { select: { fullName: true } },
    },
  });

  if (!notification) {
    throw new AppError(404, messages.error.notification.notFound);
  }

  await prisma.notificationRead.upsert({
    where: {
      notificationId_userId: { notificationId, userId },
    },
    create: { notificationId, userId },
    update: {},
  });

  return toNotificationPayload(notification, true);
}

async function markAllOrganizerNotificationsRead(
  ctx: OrganizerContext,
  userId: number,
) {
  const baseWhere = buildOrganizerBaseWhere(ctx);
  if (!baseWhere) return { markedCount: 0 };

  let markedCount = 0;
  while (true) {
    const unreadRows = await prisma.notification.findMany({
      where: {
        ...baseWhere,
        reads: { none: { userId } },
      },
      select: { id: true },
      take: 1000,
    });

    if (unreadRows.length === 0) break;

    const result = await prisma.notificationRead.createMany({
      data: unreadRows.map((row) => ({
        notificationId: row.id,
        userId,
      })),
      skipDuplicates: true,
    });
    markedCount += result.count;
    if (unreadRows.length < 1000 || result.count === 0) break;
  }

  return { markedCount };
}

export default {
  listOrganizerNotifications,
  getOrganizerUnreadCount,
  markOrganizerNotificationRead,
  markAllOrganizerNotificationsRead,
};
