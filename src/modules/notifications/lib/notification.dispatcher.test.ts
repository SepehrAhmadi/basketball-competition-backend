import test from "node:test";
import assert from "node:assert/strict";
import type { NotificationPayload } from "../../../realtime/realtime.types.ts";
import {
  dispatchToChannels,
  registerNotificationChannel,
  type NotificationDeliveryContext,
} from "./notification.dispatcher.ts";
import { USER_NOTIFICATION_TEMPLATES } from "./notification.templates.ts";

function makeDummyPayload(): NotificationPayload {
  return {
    id: 1,
    scope: "USER",
    type: "team_request.received",
    action: "invite",
    requiredPermission: null,
    actorUserId: 10,
    actorName: "مدیر باشگاه",
    entityType: "MEMBERSHIP_REQUEST",
    entityId: 55,
    title: "درخواست جدید عضویت در تیم",
    message: "شما دعوت شده‌اید",
    metadata: { requestId: 55 },
    isRead: false,
    createdAt: new Date().toISOString(),
  };
}

test("dispatchToChannels filters by allowedChannels and forwards deliveryContext", async () => {
  const calls: Array<{
    channel: string;
    userId: number;
    context?: NotificationDeliveryContext;
  }> = [];

  const unregisterPush = registerNotificationChannel({
    name: "test-push",
    channelType: "push",
    sendUser(userId, _payload, context) {
      calls.push({ channel: "push", userId, context });
    },
  });

  const unregisterSms = registerNotificationChannel({
    name: "test-sms",
    channelType: "sms",
    sendUser(userId, _payload, context) {
      calls.push({ channel: "sms", userId, context });
    },
  });

  try {
    const payload = makeDummyPayload();
    const ctx: NotificationDeliveryContext = {
      templateKey: "team_request.received",
      templateParams: { teamName: "تهران", role: "PLAYER" },
      channels: USER_NOTIFICATION_TEMPLATES["team_request.received"].channels,
      smsTemplate: USER_NOTIFICATION_TEMPLATES["team_request.received"].smsTemplate,
    };

    // Only push + sms registered here that match ["in_app", "push", "sms"] (socket.io has no active IO server so it's a no-op)
    await dispatchToChannels(
      (ch) => ch.sendUser?.(42, payload, ctx),
      ctx.channels,
    );

    assert.equal(calls.length, 2);
    assert.deepEqual(
      calls.map((c) => c.channel).sort(),
      ["push", "sms"],
    );
    assert.equal(calls[0]?.context?.smsTemplate, "team-invite");
    assert.equal(calls[0]?.context?.templateKey, "team_request.received");

    // When template restricts to ["in_app"], push & sms must NOT be called
    calls.length = 0;
    await dispatchToChannels(
      (ch) => ch.sendUser?.(42, payload, { channels: ["in_app"] }),
      USER_NOTIFICATION_TEMPLATES["team_request.canceled"].channels,
    );
    assert.equal(calls.length, 0);
  } finally {
    unregisterPush();
    unregisterSms();
  }
});

test("dispatchToChannels isolates channel failures via Promise.allSettled", async () => {
  let healthyCalled = false;

  const unregisterBroken = registerNotificationChannel({
    name: "test-broken-push",
    channelType: "push",
    async sendUser() {
      throw new Error("Simulated push outage");
    },
  });

  const unregisterHealthy = registerNotificationChannel({
    name: "test-healthy-sms",
    channelType: "sms",
    sendUser() {
      healthyCalled = true;
    },
  });

  try {
    await dispatchToChannels(
      (ch) => ch.sendUser?.(7, makeDummyPayload()),
      ["push", "sms"],
    );
    assert.equal(healthyCalled, true);
  } finally {
    unregisterBroken();
    unregisterHealthy();
  }
});
