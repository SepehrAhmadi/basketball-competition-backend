import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import prisma from "../../config/db.config.ts";
import {
  notifyAdmin,
  notifyAdminEvent,
  notifyUsers,
  registerNotificationChannel,
} from "./lib/notification.dispatcher.ts";
import notificationsService from "./notifications.service.ts";
import notificationsAdminService from "./admin/notifications.admin.service.ts";

const RUN_TAG = `notif_test_${Date.now()}`;

describe("notifications module (user isolation, admin RBAC, per-user read state)", () => {
  let userAId: number;
  let userBId: number;
  let teamAdminId: number;
  let superAdminId: number;
  const createdNotificationIds: number[] = [];

  before(async () => {
    const passwordHash = await bcrypt.hash("TestPass123!", 4);
    const makeUser = (suffix: string) =>
      prisma.user.create({
        data: {
          fullName: `کاربر تست ${suffix}`,
          email: `${RUN_TAG}_${suffix}@example.com`,
          passwordHash,
          status: "ACTIVE",
        },
      });

    const [userA, userB, teamAdmin, superAdmin] = await Promise.all([
      makeUser("a"),
      makeUser("b"),
      makeUser("team_admin"),
      makeUser("super_admin"),
    ]);

    userAId = userA.id;
    userBId = userB.id;
    teamAdminId = teamAdmin.id;
    superAdminId = superAdmin.id;

    const pastDate = new Date(Date.now() - 60_000);
    await prisma.userAdmin.create({
      data: {
        userId: teamAdminId,
        level: "ADMIN",
        createdAt: pastDate,
        permissions: {
          create: [{ permission: "teams.create" }],
        },
      },
    });

    await prisma.userAdmin.create({
      data: {
        userId: superAdminId,
        level: "SUPER_ADMIN",
        createdAt: pastDate,
      },
    });
  });

  after(async () => {
    if (createdNotificationIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { id: { in: createdNotificationIds } },
      });
    }
    const userIds = [userAId, userBId, teamAdminId, superAdminId].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.adminPermission.deleteMany({
        where: { userAdmin: { userId: { in: userIds } } },
      });
      await prisma.userAdmin.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    await prisma.$disconnect();
  });

  it("isolates personal user notifications and prevents cross-user reads", async () => {
    const created = await notifyUsers({
      recipientUserIds: [userAId],
      actorUserId: teamAdminId,
      type: "roster.member_added",
      action: "create",
      entityType: "TEAM",
      entityId: 5,
      title: "اضافه شدن به تیم",
      message: "شما به تیم اضافه شدید.",
    });
    assert.equal(created.length, 1);
    const notifId = created[0]!.id;
    createdNotificationIds.push(notifId);

    const listA = await notificationsService.listUserNotifications(userAId, {
      page: 1,
      pageSize: 20,
    });
    assert.equal(listA.total, 1);
    assert.equal(listA.unreadCount, 1);
    assert.equal(listA.items[0]?.id, notifId);
    assert.equal(listA.items[0]?.isRead, false);

    const listB = await notificationsService.listUserNotifications(userBId, {
      page: 1,
      pageSize: 20,
    });
    assert.equal(listB.total, 0);
    assert.equal(listB.unreadCount, 0);

    await assert.rejects(
      () => notificationsService.markUserNotificationRead(userBId, notifId),
      (err: { statusCode?: number }) => err.statusCode === 404,
    );

    const readItem = await notificationsService.markUserNotificationRead(
      userAId,
      notifId,
    );
    assert.equal(readItem.isRead, true);

    const unreadAfter = await notificationsService.getUserUnreadCount(userAId);
    assert.equal(unreadAfter.unreadCount, 0);
  });

  it("scopes admin notifications by expanded permission, shows self-actions, and tracks reads per admin", async () => {
    const teamNotif = await notifyAdminEvent("team.created", {
      actorUserId: teamAdminId,
      entityId: 10,
      params: { name: "تیم تست" },
    });
    assert.ok(teamNotif);
    createdNotificationIds.push(teamNotif.id);

    const gameNotif = await notifyAdmin({
      requiredPermission: "games.view",
      actorUserId: superAdminId,
      type: "game.created",
      action: "create",
      entityType: "GAME",
      entityId: 20,
      title: "بازی جدید",
      message: "بازی جدید ثبت شد.",
    });
    assert.ok(gameNotif);
    createdNotificationIds.push(gameNotif.id);

    // teamAdmin has teams.create -> implies teams.view -> sees teamNotif (even though they created it), NOT gameNotif
    const teamAdminList = await notificationsAdminService.listAdminNotifications(
      teamAdminId,
      { page: 1, pageSize: 50 },
    );
    const teamAdminIds = teamAdminList.items.map((i) => i.id);
    assert.ok(teamAdminIds.includes(teamNotif.id));
    assert.ok(!teamAdminIds.includes(gameNotif.id));

    // teamAdmin cannot mark gameNotif as read
    await assert.rejects(
      () =>
        notificationsAdminService.markAdminNotificationRead(
          teamAdminId,
          gameNotif.id,
        ),
      (err: { statusCode?: number }) => err.statusCode === 404,
    );

    // SUPER_ADMIN sees BOTH
    const superList = await notificationsAdminService.listAdminNotifications(
      superAdminId,
      { page: 1, pageSize: 50 },
    );
    const superIds = superList.items.map((i) => i.id);
    assert.ok(superIds.includes(teamNotif.id));
    assert.ok(superIds.includes(gameNotif.id));

    // Marking read by teamAdmin does NOT mark it read for superAdmin
    await notificationsAdminService.markAdminNotificationRead(
      teamAdminId,
      teamNotif.id,
    );

    const teamAdminItem = (
      await notificationsAdminService.listAdminNotifications(teamAdminId, {
        page: 1,
        pageSize: 50,
      })
    ).items.find((i) => i.id === teamNotif.id);
    const superAdminItem = (
      await notificationsAdminService.listAdminNotifications(superAdminId, {
        page: 1,
        pageSize: 50,
      })
    ).items.find((i) => i.id === teamNotif.id);

    assert.equal(teamAdminItem?.isRead, true);
    assert.equal(superAdminItem?.isRead, false);

    // markAllAdminNotificationsRead marks remaining unread for superAdmin
    const markAllRes =
      await notificationsAdminService.markAllAdminNotificationsRead(
        superAdminId,
      );
    assert.ok(markAllRes.markedCount >= 2);
    const superUnread =
      await notificationsAdminService.getAdminUnreadCount(superAdminId);
    assert.equal(superUnread.unreadCount, 0);
  });

  it("supports pluggable delivery channels for future Web Push integration", async () => {
    const delivered: number[] = [];
    registerNotificationChannel({
      name: "mock-web-push",
      sendUser(userId) {
        delivered.push(userId);
      },
    });

    const created = await notifyUsers({
      recipientUserIds: [userBId],
      type: "test.push_hook",
      action: "create",
      title: "تست کانال",
      message: "پیام تست کانال جدید",
    });
    createdNotificationIds.push(...created.map((c) => c.id));

    assert.deepEqual(delivered, [userBId]);
  });
});
