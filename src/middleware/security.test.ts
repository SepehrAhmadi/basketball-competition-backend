import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import {
  getRateLimitConfig,
  parseTrustProxy,
} from "../config/rateLimit.config.ts";
import { createHelmetMiddleware } from "./helmet.middleware.ts";
import {
  createRateLimiters,
  getAuthIdentifierKey,
  getUserOrIpKey,
} from "./rateLimit.middleware.ts";
import errorHandler from "./errorHandler.ts";
import { messages } from "../language/message.ts";

test("parseTrustProxy handles local, numeric hops, named values, and booleans", () => {
  assert.equal(parseTrustProxy(undefined), false);
  assert.equal(parseTrustProxy(""), false);
  assert.equal(parseTrustProxy("false"), false);
  assert.equal(parseTrustProxy("0"), false);
  assert.equal(parseTrustProxy("1"), 1);
  assert.equal(parseTrustProxy("2"), 2);
  assert.equal(parseTrustProxy("loopback"), "loopback");
  assert.equal(parseTrustProxy("127.0.0.1"), "127.0.0.1");
  assert.equal(parseTrustProxy("true"), true);
});

test("getRateLimitConfig disables by default in test env unless explicitly enabled", () => {
  const defaultTestCfg = getRateLimitConfig({ NODE_ENV: "test" });
  assert.equal(defaultTestCfg.enabled, false);
  assert.equal(defaultTestCfg.trustProxy, false);

  const optedInTestCfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    TRUST_PROXY: "1",
    RATE_LIMIT_GLOBAL_MAX: "500",
    RATE_LIMIT_AUTH_MAX: "7",
  });
  assert.equal(optedInTestCfg.enabled, true);
  assert.equal(optedInTestCfg.trustProxy, 1);
  assert.equal(optedInTestCfg.rules.globalApi.limit, 500);
  assert.equal(optedInTestCfg.rules.authStrict.limit, 7);
});

test("createHelmetMiddleware sets security headers, cross-origin CORP, production HSTS, and relaxed tool CSP", async () => {
  const prodApp = express();
  prodApp.use(createHelmetMiddleware(true));
  prodApp.get("/api/v1/ping", (_req, res) => res.json({ ok: true }));
  prodApp.get("/uploads/avatar.png", (_req, res) => res.send("img"));
  prodApp.get("/docs", (_req, res) => res.send("<html>swagger</html>"));
  prodApp.get("/dev/logs", (_req, res) => res.send("<html>logs</html>"));

  const apiRes = await request(prodApp).get("/api/v1/ping");
  assert.equal(apiRes.status, 200);
  assert.equal(apiRes.headers["x-powered-by"], undefined);
  assert.equal(apiRes.headers["x-content-type-options"], "nosniff");
  assert.equal(apiRes.headers["cross-origin-resource-policy"], "cross-origin");
  assert.ok(apiRes.headers["strict-transport-security"]);
  assert.match(
    apiRes.headers["content-security-policy"] ?? "",
    /script-src 'self'(?:;|$)/,
  );

  const uploadRes = await request(prodApp).get("/uploads/avatar.png");
  assert.equal(
    uploadRes.headers["cross-origin-resource-policy"],
    "cross-origin",
  );

  const docsRes = await request(prodApp).get("/docs");
  assert.match(
    docsRes.headers["content-security-policy"] ?? "",
    /script-src 'self' 'unsafe-inline'/,
  );

  const logsRes = await request(prodApp).get("/dev/logs");
  assert.match(
    logsRes.headers["content-security-policy"] ?? "",
    /script-src 'self' 'unsafe-inline'/,
  );

  const devApp = express();
  devApp.use(createHelmetMiddleware(false));
  devApp.get("/api/v1/ping", (_req, res) => res.json({ ok: true }));
  const devRes = await request(devApp).get("/api/v1/ping");
  assert.equal(devRes.headers["strict-transport-security"], undefined);
});

test("globalApiLimiter returns 429 Persian AppError with draft-8 and Retry-After headers", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    RATE_LIMIT_GLOBAL_MAX: "2",
    RATE_LIMIT_GLOBAL_WINDOW_MS: "60000",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.get("/uploads/logo.png", (_req, res) => res.send("static"));
  app.use("/api/v1", limiters.globalApiLimiter);
  app.get("/api/v1/ping", (_req, res) => res.json({ ok: true }));
  app.use(errorHandler);

  const r1 = await request(app).get("/api/v1/ping");
  assert.equal(r1.status, 200);
  assert.ok(r1.headers["ratelimit"]);
  assert.ok(r1.headers["ratelimit-policy"]);

  const r2 = await request(app).get("/api/v1/ping");
  assert.equal(r2.status, 200);

  const r3 = await request(app).get("/api/v1/ping");
  assert.equal(r3.status, 429);
  assert.ok(r3.headers["retry-after"]);
  assert.deepEqual(r3.body, {
    statusCode: 429,
    message: messages.error.common.tooManyRequests,
  });

  // Static uploads outside /api/v1 remain unaffected
  const uploadRes = await request(app).get("/uploads/logo.png");
  assert.equal(uploadRes.status, 200);
});

test("authStrictLimiter scopes failed attempts by IP + identifier and skips successful logins", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    RATE_LIMIT_AUTH_MAX: "2",
    RATE_LIMIT_AUTH_WINDOW_MS: "60000",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.use(express.json());
  app.post("/auth/login", limiters.authStrictLimiter, (req, res) => {
    if (req.body.password === "correct") {
      return res.status(200).json({ ok: true });
    }
    return res.status(401).json({ statusCode: 401, message: "Invalid" });
  });
  app.use(errorHandler);

  // Successful logins do not consume quota
  for (let i = 0; i < 3; i += 1) {
    const okRes = await request(app)
      .post("/auth/login")
      .send({ identifier: "09120000001", password: "correct" });
    assert.equal(okRes.status, 200);
  }

  // Two failed attempts for user A hit the limit on the 3rd attempt
  const f1 = await request(app)
    .post("/auth/login")
    .send({ identifier: "09120000001", password: "wrong" });
  assert.equal(f1.status, 401);

  const f2 = await request(app)
    .post("/auth/login")
    .send({ identifier: " 09120000001 ", password: "wrong" });
  assert.equal(f2.status, 401);

  const f3 = await request(app)
    .post("/auth/login")
    .send({ identifier: "09120000001", password: "wrong" });
  assert.equal(f3.status, 429);

  // User B on the same shared venue Wi-Fi IP is NOT locked out
  const otherUserRes = await request(app)
    .post("/auth/login")
    .send({ identifier: "09120000002", password: "wrong" });
  assert.equal(otherUserRes.status, 401);
});

test("trust proxy = 1 isolates rate-limit buckets by X-Forwarded-For client IP", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    TRUST_PROXY: "1",
    RATE_LIMIT_GLOBAL_MAX: "1",
    RATE_LIMIT_GLOBAL_WINDOW_MS: "60000",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.set("trust proxy", cfg.trustProxy);
  app.use("/api/v1", limiters.globalApiLimiter);
  app.get("/api/v1/ping", (req, res) => res.json({ ip: req.ip }));
  app.use(errorHandler);

  const clientA1 = await request(app)
    .get("/api/v1/ping")
    .set("X-Forwarded-For", "203.0.113.10");
  assert.equal(clientA1.status, 200);
  assert.equal(clientA1.body.ip, "203.0.113.10");

  const clientA2 = await request(app)
    .get("/api/v1/ping")
    .set("X-Forwarded-For", "203.0.113.10");
  assert.equal(clientA2.status, 429);

  const clientB1 = await request(app)
    .get("/api/v1/ping")
    .set("X-Forwarded-For", "203.0.113.20");
  assert.equal(clientB1.status, 200);
  assert.equal(clientB1.body.ip, "203.0.113.20");
});

test("user-keyed limiters isolate authenticated users behind the same IP", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    RATE_LIMIT_SCORESHEET_MAX: "1",
    RATE_LIMIT_SCORESHEET_WINDOW_MS: "60000",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.use((req, _res, next) => {
    const rawId = req.headers["x-test-user-id"];
    if (typeof rawId === "string") {
      req.userId = Number.parseInt(rawId, 10);
    }
    next();
  });
  app.post("/scoresheet/events", limiters.liveScoresheetLimiter, (_req, res) =>
    res.json({ ok: true }),
  );
  app.use(errorHandler);

  const u1First = await request(app)
    .post("/scoresheet/events")
    .set("x-test-user-id", "101");
  assert.equal(u1First.status, 200);

  const u1Second = await request(app)
    .post("/scoresheet/events")
    .set("x-test-user-id", "101");
  assert.equal(u1Second.status, 429);

  const u2First = await request(app)
    .post("/scoresheet/events")
    .set("x-test-user-id", "202");
  assert.equal(u2First.status, 200);
});

test("rate limiters bypass completely when enabled is false", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "false",
    RATE_LIMIT_GLOBAL_MAX: "1",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.use("/api/v1", limiters.globalApiLimiter);
  app.get("/api/v1/ping", (_req, res) => res.json({ ok: true }));

  for (let i = 0; i < 4; i += 1) {
    const res = await request(app).get("/api/v1/ping");
    assert.equal(res.status, 200);
  }
});

test("key helper functions normalize userId and identifier safely", () => {
  const authedReq = { userId: 42, ip: "127.0.0.1" } as express.Request;
  assert.equal(getUserOrIpKey(authedReq), "user:42");

  const guestReq = { ip: "127.0.0.1" } as express.Request;
  assert.equal(getUserOrIpKey(guestReq), "ip:127.0.0.1");

  const loginReq = {
    ip: "127.0.0.1",
    body: { identifier: "  USER@Example.com  " },
  } as express.Request;
  assert.equal(
    getAuthIdentifierKey(loginReq),
    "ip:127.0.0.1:id:user@example.com",
  );
});

test("logDashboardLimiter blocks repeated 401 failures while allowing valid 200 polling", async () => {
  const cfg = getRateLimitConfig({
    NODE_ENV: "test",
    RATE_LIMIT_ENABLED: "true",
    RATE_LIMIT_LOG_DASHBOARD_MAX: "2",
    RATE_LIMIT_LOG_DASHBOARD_WINDOW_MS: "60000",
  });
  const limiters = createRateLimiters(cfg);

  const app = express();
  app.use("/dev/logs", limiters.logDashboardLimiter, (req, res) => {
    if (req.headers.authorization === "Basic ok") {
      return res.status(200).json({ ok: true });
    }
    return res.status(401).json({ statusCode: 401, message: "Unauthorized" });
  });
  app.use(errorHandler);

  // Valid 200 polling does not burn quota
  for (let i = 0; i < 4; i += 1) {
    const okRes = await request(app)
      .get("/dev/logs")
      .set("Authorization", "Basic ok");
    assert.equal(okRes.status, 200);
  }

  // Invalid credentials burn quota and trigger 429 on 3rd attempt
  assert.equal((await request(app).get("/dev/logs")).status, 401);
  assert.equal((await request(app).get("/dev/logs")).status, 401);
  assert.equal((await request(app).get("/dev/logs")).status, 429);
});
