import prisma from "../../config/db.config.ts";
import AppError from "../../utils/appError.ts";
import { messages } from "../../language/message.ts";
import type { Prisma } from "../../prisma/generated/prisma/client.ts";
import { jalaliDateToTehranBoundary } from "../../utils/date.util.ts";
import { toNotificationPayload } from "./lib/notification.mapper.ts";
import type { ListNotificationsQuery } from "./notifications.validation.ts";

function buildUserBaseWhere(userId: number): Prisma.NotificationWhereInput {
  return {
    scope: "USER",
    recipientUserId: userId,
  };
}

async function listUserNotifications(
  userId: number,
  query: ListNotificationsQuery,
) {
  const baseWhere = buildUserBaseWhere(userId);
  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (query.fromDate) {
    createdAtFilter.gte = jalaliDateToTehranBoundary(query.fromDate, "start");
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

async function getUserUnreadCount(userId: number) {
  const unreadCount = await prisma.notification.count({
    where: {
      ...buildUserBaseWhere(userId),
      reads: { none: { userId } },
    },
  });
  return { unreadCount };
}

async function markUserNotificationRead(
  userId: number,
  notificationId: number,
) {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      ...buildUserBaseWhere(userId),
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

async function markAllUserNotificationsRead(userId: number) {
  let markedCount = 0;
  while (true) {
    const unreadRows = await prisma.notification.findMany({
      where: {
        ...buildUserBaseWhere(userId),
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
  listUserNotifications,
  getUserUnreadCount,
  markUserNotificationRead,
  markAllUserNotificationsRead,
};
