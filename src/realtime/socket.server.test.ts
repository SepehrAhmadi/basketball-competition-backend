import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { io as createClient, type Socket } from "socket.io-client";
import {
  closeSocket,
  getIO,
  initSocket,
  syncAdminSocketRooms,
} from "./socket.server.ts";
import {
  emitGameScoresheetUpdated,
  emitLiveGameSummaryUpdated,
  hasGameLiveSubscribers,
  hasLiveGamesListSubscribers,
} from "./game-live.emitter.ts";
import {
  emitAdminNotification,
  emitUserNotification,
} from "./notification.emitter.ts";
import type {
  ClientToServerEvents,
  LiveGameSummaryPayload,
  LiveScoresheetPayload,
  NotificationPayload,
  ServerToClientEvents,
} from "./realtime.types.ts";

type TestClient = Socket<ServerToClientEvents, ClientToServerEvents>;

const TEST_SECRET = "test-access-token-secret-for-socket";

function signToken(payload: {
  userId: number;
  roles?: string[];
  adminLevel: "ADMIN" | "SUPER_ADMIN" | null;
  permissions?: string[];
}) {
  return jwt.sign(
    {
      userId: payload.userId,
      roles: payload.roles ?? [],
      adminLevel: payload.adminLevel,
      permissions: payload.permissions ?? [],
    },
    TEST_SECRET,
    { expiresIn: "10m" },
  );
}

function connectClient(baseUrl: string, token?: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const client: TestClient = createClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      ...(token ? { auth: { token } } : {}),
    });
    client.once("connect", () => resolve(client));
    client.once("connect_error", (err) => {
      client.close();
      reject(err);
    });
  });
}

function waitForEvent<K extends keyof ServerToClientEvents>(
  client: TestClient,
  event: K,
  timeoutMs = 1500,
): Promise<Parameters<ServerToClientEvents[K]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for event "${String(event)}"`));
    }, timeoutMs);
    (client as Socket).once(
      event as string,
      (payload: Parameters<ServerToClientEvents[K]>[0]) => {
        clearTimeout(timer);
        resolve(payload);
      },
    );
  });
}

function assertNoEvent<K extends keyof ServerToClientEvents>(
  client: TestClient,
  event: K,
  waitMs = 150,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const handler = () => {
      clearTimeout(timer);
      reject(new Error(`Unexpected event "${String(event)}" received`));
    };
    const timer = setTimeout(() => {
      (client as Socket).off(event as string, handler);
      resolve();
    }, waitMs);
    (client as Socket).once(event as string, handler);
  });
}

function makeSampleNotification(
  overrides: Partial<NotificationPayload> = {},
): NotificationPayload {
  return {
    id: 1,
    scope: "USER",
    type: "test.event",
    action: "create",
    requiredPermission: null,
    actorUserId: 99,
    actorName: "ادمین تست",
    entityType: "GAME",
    entityId: 42,
    title: "عنوان تست",
    message: "پیام تست",
    metadata: null,
    isRead: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("realtime socket server (fail-safe before init)", () => {
  it("returns null from getIO and does not throw on emit before initSocket", () => {
    assert.equal(getIO(), null);
    assert.equal(hasGameLiveSubscribers(1), false);
    assert.equal(hasLiveGamesListSubscribers(), false);

    assert.doesNotThrow(() => {
      emitLiveGameSummaryUpdated({
        gameId: 1,
        leagueEditionId: 1,
        status: "LIVE",
        currentPeriod: 1,
        homeScore: 2,
        awayScore: 0,
        resultType: null,
        timestamp: new Date().toISOString(),
      });
      emitUserNotification(1, makeSampleNotification());
      emitAdminNotification("games.view", makeSampleNotification({ scope: "ADMIN", requiredPermission: "games.view" }));
    });
  });
});

describe("realtime socket server (live stats & notification rooms)", () => {
  let httpServer: http.Server;
  let baseUrl: string;
  let originalSecret: string | undefined;

  before(async () => {
    originalSecret = process.env.ACCESS_TOKEN_SECRET;
    process.env.ACCESS_TOKEN_SECRET = TEST_SECRET;

    httpServer = http.createServer();
    initSocket(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await closeSocket();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    if (originalSecret === undefined) {
      delete process.env.ACCESS_TOKEN_SECRET;
    } else {
      process.env.ACCESS_TOKEN_SECRET = originalSecret;
    }
  });

  it("allows guest connection to subscribe to live game and live-games rooms", async () => {
    const guest = await connectClient(baseUrl);
    try {
      const subAck = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        guest.emit("game:subscribe", 42, resolve);
      });
      assert.deepEqual(subAck, { ok: true });
      assert.equal(hasGameLiveSubscribers(42), true);

      const listAck = await new Promise<{ ok: boolean }>((resolve) => {
        guest.emit("live-games:subscribe", resolve);
      });
      assert.deepEqual(listAck, { ok: true });
      assert.equal(hasLiveGamesListSubscribers(), true);

      const scoresheetPromise = waitForEvent(guest, "game:scoresheet_updated");
      const summaryPromise = waitForEvent(guest, "live-games:updated");

      const sampleScoresheet = {
        gameId: 42,
        leagueEditionId: 7,
        reason: "EVENT_RECORDED",
        scoresheet: {} as LiveScoresheetPayload["scoresheet"],
        latestEvent: null,
        timestamp: new Date().toISOString(),
      } satisfies LiveScoresheetPayload;

      const sampleSummary: LiveGameSummaryPayload = {
        gameId: 42,
        leagueEditionId: 7,
        status: "LIVE",
        currentPeriod: 2,
        homeScore: 28,
        awayScore: 24,
        resultType: null,
        timestamp: new Date().toISOString(),
      };

      emitGameScoresheetUpdated(sampleScoresheet);
      emitLiveGameSummaryUpdated(sampleSummary);

      const [receivedSheet, receivedSummary] = await Promise.all([
        scoresheetPromise,
        summaryPromise,
      ]);
      assert.equal(receivedSheet.gameId, 42);
      assert.equal(receivedSheet.reason, "EVENT_RECORDED");
      assert.equal(receivedSummary.homeScore, 28);
      assert.equal(receivedSummary.awayScore, 24);
    } finally {
      guest.close();
    }
  });

  it("rejects invalid gameId on game:subscribe", async () => {
    const guest = await connectClient(baseUrl);
    try {
      const ack = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        guest.emit("game:subscribe", -5, resolve);
      });
      assert.equal(ack.ok, false);
      assert.equal(ack.error, "INVALID_GAME_ID");
    } finally {
      guest.close();
    }
  });

  it("rejects invalid JWT token at handshake with UNAUTHORIZED", async () => {
    await assert.rejects(
      () => connectClient(baseUrl, "not-a-valid-jwt"),
      (err: Error) => err.message === "UNAUTHORIZED",
    );
  });

  it("isolates personal user notifications to user:{userId}", async () => {
    const user1 = await connectClient(
      baseUrl,
      signToken({ userId: 101, roles: ["PLAYER"], adminLevel: null }),
    );
    const user2 = await connectClient(
      baseUrl,
      signToken({ userId: 202, roles: ["PLAYER"], adminLevel: null }),
    );

    try {
      const user1Promise = waitForEvent(user1, "notification:new");
      const user2NoEvent = assertNoEvent(user2, "notification:new");

      emitUserNotification(
        101,
        makeSampleNotification({ id: 10, title: "فقط برای کاربر ۱۰۱" }),
      );

      const received = await user1Promise;
      await user2NoEvent;
      assert.equal(received.id, 10);
      assert.equal(received.title, "فقط برای کاربر ۱۰۱");
    } finally {
      user1.close();
      user2.close();
    }
  });

  it("routes admin notifications by expanded permissions and SUPER_ADMIN sees all", async () => {
    // teams.create implies teams.view via expandPermissions
    const teamAdmin = await connectClient(
      baseUrl,
      signToken({
        userId: 301,
        adminLevel: "ADMIN",
        permissions: ["teams.create"],
      }),
    );
    const superAdmin = await connectClient(
      baseUrl,
      signToken({
        userId: 302,
        adminLevel: "SUPER_ADMIN",
        permissions: [],
      }),
    );

    try {
      // 1. teams.view notification -> BOTH teamAdmin and superAdmin receive it
      const teamAdminGotTeam = waitForEvent(teamAdmin, "notification:new");
      const superAdminGotTeam = waitForEvent(superAdmin, "notification:new");

      emitAdminNotification(
        "teams.view",
        makeSampleNotification({
          id: 21,
          scope: "ADMIN",
          requiredPermission: "teams.view",
          title: "تیم جدید ساخته شد",
        }),
      );

      const [t1, s1] = await Promise.all([teamAdminGotTeam, superAdminGotTeam]);
      assert.equal(t1.id, 21);
      assert.equal(s1.id, 21);

      // 2. games.view notification -> ONLY superAdmin receives it
      const teamAdminNoGame = assertNoEvent(teamAdmin, "notification:new");
      const superAdminGotGame = waitForEvent(superAdmin, "notification:new");

      emitAdminNotification(
        "games.view",
        makeSampleNotification({
          id: 22,
          scope: "ADMIN",
          requiredPermission: "games.view",
          title: "بازی جدید ثبت شد",
        }),
      );

      const s2 = await superAdminGotGame;
      await teamAdminNoGame;
      assert.equal(s2.id, 22);

      // 3. Dynamically grant games.view to teamAdmin via syncAdminSocketRooms
      await syncAdminSocketRooms(301, "ADMIN", ["games.view"]);

      const teamAdminGotGameNow = waitForEvent(teamAdmin, "notification:new");
      emitAdminNotification(
        "games.view",
        makeSampleNotification({
          id: 23,
          scope: "ADMIN",
          requiredPermission: "games.view",
        }),
      );
      const t3 = await teamAdminGotGameNow;
      assert.equal(t3.id, 23);
    } finally {
      teamAdmin.close();
      superAdmin.close();
    }
  });
});
