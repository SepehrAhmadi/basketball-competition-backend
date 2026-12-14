import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import express from "express";
import request from "supertest";
import { normalizeLogLevel } from "../config/logger.config.ts";
import { createLogger } from "./logger.ts";
import { createHttpLoggerMiddleware } from "../middleware/httpLogger.middleware.ts";
import { createLogDashboardAuth } from "../middleware/logDashboardAuth.middleware.ts";
import errorHandler from "../middleware/errorHandler.ts";
import AppError from "../utils/appError.ts";
import {
  listLogFiles,
  readLogEntries,
  resolveSafeLogPath,
  validateLogFileName,
} from "./dashboard/logReader.service.ts";
import { createLogDashboardRouter } from "./dashboard/dashboard.routes.ts";

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function basicHeader(user: string, pass: string): string {
  return `Basic ${Buffer.from(`${user}:${pass}`, "utf8").toString("base64")}`;
}

test("normalizeLogLevel maps legacy Winston levels and falls back safely", () => {
  assert.equal(normalizeLogLevel("http", false), "info");
  assert.equal(normalizeLogLevel("HTTP", true), "info");
  assert.equal(normalizeLogLevel("verbose", false), "debug");
  assert.equal(normalizeLogLevel("silly", false), "trace");
  assert.equal(normalizeLogLevel("warn", false), "warn");
  assert.equal(normalizeLogLevel("fatal", true), "fatal");
  assert.equal(normalizeLogLevel("unknown-level", true), "info");
  assert.equal(normalizeLogLevel(undefined, false), "debug");
});

test("createLogger redacts sensitive fields from output JSON", () => {
  const stream = new PassThrough();
  const chunks: string[] = [];
  stream.on("data", (chunk: Buffer) => chunks.push(chunk.toString("utf8")));

  const logger = createLogger({ level: "info", isTest: false }, stream);
  logger.info(
    {
      password: "plain-password",
      refreshToken: "refresh-123",
      nested: {
        password: "nested-password",
        accessToken: "access-456",
      },
      req: {
        headers: {
          authorization: "Bearer secret-jwt",
          cookie: "jwt=secret-cookie",
        },
      },
      safeField: "visible-value",
    },
    "Sensitive test event",
  );

  const output = chunks.join("");
  const parsed = JSON.parse(output.trim()) as Record<string, any>;

  assert.equal(parsed.password, "[REDACTED]");
  assert.equal(parsed.refreshToken, "[REDACTED]");
  assert.equal(parsed.nested.password, "[REDACTED]");
  assert.equal(parsed.nested.accessToken, "[REDACTED]");
  assert.equal(parsed.req.headers.authorization, "[REDACTED]");
  assert.equal(parsed.req.headers.cookie, "[REDACTED]");
  assert.equal(parsed.safeField, "visible-value");
  assert.ok(!output.includes("plain-password"));
  assert.ok(!output.includes("secret-jwt"));
  assert.ok(!output.includes("secret-cookie"));
});

test("logDashboardAuth enforces fail-closed 404 and Basic Auth 401/200", async () => {
  const disabledApp = express();
  disabledApp.use(
    "/dev/logs",
    createLogDashboardAuth(() => ({ enabled: false, user: "dev", pass: "secret" })),
    (_req, res) => res.json({ ok: true }),
  );
  const disabledRes = await request(disabledApp).get("/dev/logs");
  assert.equal(disabledRes.status, 404);

  const missingCredsApp = express();
  missingCredsApp.use(
    "/dev/logs",
    createLogDashboardAuth(() => ({ enabled: true, user: "", pass: "" })),
    (_req, res) => res.json({ ok: true }),
  );
  const missingCredsRes = await request(missingCredsApp).get("/dev/logs");
  assert.equal(missingCredsRes.status, 404);

  const protectedApp = express();
  protectedApp.use(
    "/dev/logs",
    createLogDashboardAuth(() => ({
      enabled: true,
      user: "devuser",
      pass: "p@ss:with:colon",
    })),
    (_req, res) => res.json({ ok: true }),
  );

  const unauthRes = await request(protectedApp).get("/dev/logs");
  assert.equal(unauthRes.status, 401);
  assert.match(unauthRes.headers["www-authenticate"] ?? "", /^Basic /);

  const wrongRes = await request(protectedApp)
    .get("/dev/logs")
    .set("Authorization", basicHeader("devuser", "wrong"));
  assert.equal(wrongRes.status, 401);

  const okRes = await request(protectedApp)
    .get("/dev/logs")
    .set("Authorization", basicHeader("devuser", "p@ss:with:colon"));
  assert.equal(okRes.status, 200);
  assert.deepEqual(okRes.body, { ok: true });
});

test("logReader blocks path traversal and filters/paginates entries accurately", async (t) => {
  const tempDir = makeTempDir("bball-log-reader-");
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  assert.throws(() => validateLogFileName("../.env"), /Invalid log file name/);
  assert.throws(() => validateLogFileName("sub/app.log"), /Invalid log file name/);
  assert.throws(() => validateLogFileName("notes.txt"), /Invalid log file name/);
  assert.throws(
    () => resolveSafeLogPath("..\\secret.log", tempDir),
    /Invalid log file name/,
  );

  const appFile = path.join(tempDir, "app.2026-12-14.log");
  const errFile = path.join(tempDir, "error.2026-12-14.log");

  const lines = [
    JSON.stringify({
      level: 30,
      time: "2026-12-14T09:00:00.000Z",
      module: "http",
      requestId: "req-111",
      userId: 7,
      req: { method: "GET", url: "/api/v1/games" },
      res: { statusCode: 200 },
      responseTime: 12,
      msg: "GET /api/v1/games 200",
    }),
    JSON.stringify({
      level: 40,
      time: "2026-12-14T09:01:00.000Z",
      module: "error-handler",
      requestId: "req-222",
      userId: 9,
      msg: "Team not found",
    }),
    JSON.stringify({
      level: 50,
      time: "2026-12-14T09:02:00.000Z",
      module: "error-handler",
      requestId: "req-333",
      userId: 7,
      method: "POST",
      url: "/api/v1/games/5/result",
      err: {
        type: "Error",
        message: "Database connection lost",
        stack: "Error: Database connection lost\n    at service.ts:10",
      },
      msg: "Database connection lost",
    }),
  ];

  fs.writeFileSync(appFile, lines.join("\n") + "\n", "utf8");
  fs.writeFileSync(errFile, lines[2] + "\n", "utf8");

  const files = await listLogFiles(tempDir);
  assert.equal(files.length, 2);
  assert.ok(files.some((f) => f.name === "app.2026-12-14.log" && f.category === "app"));
  assert.ok(files.some((f) => f.name === "error.2026-12-14.log" && f.category === "error"));

  const allRes = await readLogEntries({
    logDir: tempDir,
    file: "app.2026-12-14.log",
  });
  assert.equal(allRes.summary.total, 3);
  assert.equal(allRes.summary.info, 1);
  assert.equal(allRes.summary.warn, 1);
  assert.equal(allRes.summary.error, 1);
  // Newest first
  assert.equal(allRes.items[0]?.requestId, "req-333");
  assert.equal(allRes.items[2]?.requestId, "req-111");

  const byUserRes = await readLogEntries({
    logDir: tempDir,
    file: "app.2026-12-14.log",
    userId: "7",
    level: "error",
  });
  assert.equal(byUserRes.totalFiltered, 1);
  assert.equal(byUserRes.items[0]?.err?.message, "Database connection lost");

  const byQueryRes = await readLogEntries({
    logDir: tempDir,
    file: "app.2026-12-14.log",
    q: "service.ts",
  });
  assert.equal(byQueryRes.totalFiltered, 1);
  assert.equal(byQueryRes.items[0]?.requestId, "req-333");
});

test("httpLogger and errorHandler set X-Request-Id and sanitize 500 errors in production", async () => {
  const stream = new PassThrough();
  const silentLogger = createLogger({ level: "silent", isTest: true }, stream);

  const testApp = express();
  testApp.use(createHttpLoggerMiddleware(silentLogger));
  testApp.get("/ok", (_req, res) => res.json({ ok: true }));
  testApp.get("/bad-request", (_req, _res, next) =>
    next(new AppError(400, "Bad input")),
  );
  testApp.get("/boom", () => {
    throw new Error("Sensitive DB stack hint");
  });
  testApp.use(errorHandler);

  const okRes = await request(testApp).get("/ok");
  assert.equal(okRes.status, 200);
  assert.ok(okRes.headers["x-request-id"]);

  const echoedRes = await request(testApp)
    .get("/ok")
    .set("X-Request-Id", "custom-req-42");
  assert.equal(echoedRes.headers["x-request-id"], "custom-req-42");

  const clientErrRes = await request(testApp).get("/bad-request");
  assert.equal(clientErrRes.status, 400);
  assert.equal(clientErrRes.body.message, "Bad input");

  const prevEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const prodBoom = await request(testApp)
      .get("/boom")
      .set("X-Request-Id", "boom-prod-1");
    assert.equal(prodBoom.status, 500);
    assert.equal(prodBoom.body.message, "Internal Server Error");
    assert.equal(prodBoom.body.requestId, "boom-prod-1");

    process.env.NODE_ENV = "develop";
    const devBoom = await request(testApp)
      .get("/boom")
      .set("X-Request-Id", "boom-dev-1");
    assert.equal(devBoom.status, 500);
    assert.equal(devBoom.body.message, "Sensitive DB stack hint");
    assert.equal(devBoom.body.requestId, "boom-dev-1");
  } finally {
    if (prevEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevEnv;
    }
  }
});

test("dashboard routes serve English UI and filtered entries when authenticated", async (t) => {
  const tempDir = makeTempDir("bball-log-dash-");
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(tempDir, "app.2026-12-14.log"),
    JSON.stringify({
      level: 50,
      time: "2026-12-14T10:00:00.000Z",
      module: "socket",
      requestId: "sock-1",
      msg: "Socket emit failed",
    }) + "\n",
    "utf8",
  );

  const dashApp = express();
  dashApp.use(
    "/dev/logs",
    createLogDashboardRouter({
      logDir: tempDir,
      authMiddleware: createLogDashboardAuth(() => ({
        enabled: true,
        user: "admin",
        pass: "secret",
      })),
    }),
  );

  const unauth = await request(dashApp).get("/dev/logs/api/files");
  assert.equal(unauth.status, 401);

  const htmlRes = await request(dashApp)
    .get("/dev/logs")
    .set("Authorization", basicHeader("admin", "secret"));
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.text, /Developer Log Viewer/);
  assert.match(htmlRes.text, /lang="en"/);

  const entriesRes = await request(dashApp)
    .get("/dev/logs/api/entries?module=socket")
    .set("Authorization", basicHeader("admin", "secret"));
  assert.equal(entriesRes.status, 200);
  assert.equal(entriesRes.body.totalFiltered, 1);
  assert.equal(entriesRes.body.items[0].msg, "Socket emit failed");
});
