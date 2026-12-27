import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cors from "cors";
import request from "supertest";
import corsOptions from "../../config/corsOptions.ts";
import errorHandler from "../errorHandler.ts";
import {
  createResolveOrganizerContext,
  requireOrganizerOwner,
} from "./resolveOrganizerContext.middleware.ts";
import {
  parseOrganizerIdHeader,
  type OrganizerContextLoader,
  type OrganizerMembershipRecord,
} from "../../authz/organizer-context.ts";
import { ORGANIZER_PERMISSION_CODES } from "../../shared/permissions/organizer.permissions.ts";

function buildMembership(
  overrides: Partial<OrganizerMembershipRecord> = {},
): OrganizerMembershipRecord {
  return {
    id: 10,
    isOwner: false,
    status: "ACTIVE",
    organizer: {
      id: 7,
      name: "Tehran Basketball Board",
      slug: "tehran-board",
      organizerType: "REGIONAL_BOARD",
      entityKind: "LEGAL_ENTITY",
      verificationBadge: "NONE",
      autoApproveLeagues: false,
      status: "ACTIVE",
    },
    roles: [],
    ...overrides,
  };
}

function createTestApp(
  loader: OrganizerContextLoader,
  options: { userId?: number | null; ownerOnly?: boolean } = {},
) {
  const app = express();
  app.use(cors(corsOptions));
  app.use((req, _res, next) => {
    if (options.userId !== null) {
      req.userId = options.userId ?? 42;
    }
    next();
  });

  const resolve = createResolveOrganizerContext(loader);
  if (options.ownerOnly) {
    app.put("/test", resolve, requireOrganizerOwner, (req, res) => {
      res.status(200).json({ ctx: req.organizerContext });
    });
  } else {
    app.get("/test", resolve, (req, res) => {
      res.status(200).json({ ctx: req.organizerContext });
    });
  }

  app.use(errorHandler);
  return app;
}

test("parseOrganizerIdHeader accepts only strict positive safe integers", () => {
  assert.equal(parseOrganizerIdHeader("1"), 1);
  assert.equal(parseOrganizerIdHeader("  42 "), 42);
  assert.equal(parseOrganizerIdHeader(undefined), null);
  assert.equal(parseOrganizerIdHeader(""), null);
  assert.equal(parseOrganizerIdHeader("0"), null);
  assert.equal(parseOrganizerIdHeader("-5"), null);
  assert.equal(parseOrganizerIdHeader("abc"), null);
  assert.equal(parseOrganizerIdHeader("12abc"), null);
  assert.equal(parseOrganizerIdHeader("1.5"), null);
  assert.equal(parseOrganizerIdHeader("01"), null);
});

test("resolveOrganizerContext returns 401 when req.userId is missing", async () => {
  const app = createTestApp(async () => buildMembership(), { userId: null });
  const res = await request(app).get("/test").set("X-Organizer-Id", "7");
  assert.equal(res.status, 401);
});

test("resolveOrganizerContext returns 400 when X-Organizer-Id is missing or invalid", async () => {
  const app = createTestApp(async () => buildMembership());

  const missingRes = await request(app).get("/test");
  assert.equal(missingRes.status, 400);

  const blankRes = await request(app).get("/test").set("X-Organizer-Id", "   ");
  assert.equal(blankRes.status, 400);

  for (const invalid of ["0", "-5", "abc", "12abc", "1.5"]) {
    const res = await request(app).get("/test").set("X-Organizer-Id", invalid);
    assert.equal(res.status, 400, `Expected 400 for header value "${invalid}"`);
  }
});

test("resolveOrganizerContext returns 403 (never 404) when membership does not exist", async () => {
  const app = createTestApp(async () => null);
  const res = await request(app).get("/test").set("X-Organizer-Id", "999");
  assert.equal(res.status, 403);
});

test("resolveOrganizerContext returns 403 when organizer or member is suspended", async () => {
  const suspendedOrgApp = createTestApp(async () =>
    buildMembership({
      organizer: {
        ...buildMembership().organizer,
        status: "SUSPENDED",
      },
    }),
  );
  const orgRes = await request(suspendedOrgApp)
    .get("/test")
    .set("X-Organizer-Id", "7");
  assert.equal(orgRes.status, 403);

  const suspendedMemberApp = createTestApp(async () =>
    buildMembership({ status: "SUSPENDED" }),
  );
  const memberRes = await request(suspendedMemberApp)
    .get("/test")
    .set("X-Organizer-Id", "7");
  assert.equal(memberRes.status, 403);
});

test("resolveOrganizerContext computes union + expanded permissions across multiple roles", async () => {
  const membership = buildMembership({
    isOwner: false,
    roles: [
      {
        organizerRole: {
          id: 1,
          name: "آمارگیر زنده",
          permissions: [{ permission: "games.result" }],
        },
      },
      {
        organizerRole: {
          id: 2,
          name: "مسئول تنظیمات",
          permissions: [{ permission: "organizer.settings.update" }],
        },
      },
    ],
  });
  let capturedArgs: [number, number] | null = null;
  const app = createTestApp(async (organizerId, userId) => {
    capturedArgs = [organizerId, userId];
    return membership;
  });

  const res = await request(app).get("/test").set("x-organizer-id", "7");
  assert.equal(res.status, 200);
  assert.deepEqual(capturedArgs, [7, 42]);
  assert.deepEqual(res.body.ctx.roles, [
    { id: 1, name: "آمارگیر زنده" },
    { id: 2, name: "مسئول تنظیمات" },
  ]);
  assert.ok(res.body.ctx.permissions.includes("games.result"));
  assert.ok(res.body.ctx.permissions.includes("games.view"));
  assert.ok(res.body.ctx.permissions.includes("league-roster.view"));
  assert.ok(res.body.ctx.permissions.includes("organizer.settings.update"));
  assert.ok(res.body.ctx.permissions.includes("organizer.settings.view"));
  assert.equal(res.body.ctx.permissions.includes("seasons.delete"), false);
});

test("resolveOrganizerContext grants all organizer permissions to OWNER", async () => {
  const app = createTestApp(async () => buildMembership({ isOwner: true }));
  const res = await request(app).get("/test").set("X-Organizer-Id", "7");
  assert.equal(res.status, 200);
  assert.equal(res.body.ctx.isOwner, true);
  assert.equal(
    res.body.ctx.permissions.length,
    ORGANIZER_PERMISSION_CODES.length,
  );
});

test("requireOrganizerOwner blocks non-owners with 403 and allows owners with 200", async () => {
  const nonOwnerApp = createTestApp(
    async () => buildMembership({ isOwner: false }),
    { ownerOnly: true },
  );
  const deniedRes = await request(nonOwnerApp)
    .put("/test")
    .set("X-Organizer-Id", "7");
  assert.equal(deniedRes.status, 403);

  const ownerApp = createTestApp(
    async () => buildMembership({ isOwner: true }),
    { ownerOnly: true },
  );
  const allowedRes = await request(ownerApp)
    .put("/test")
    .set("X-Organizer-Id", "7");
  assert.equal(allowedRes.status, 200);
  assert.equal(allowedRes.body.ctx.isOwner, true);
});

test("CORS preflight permits X-Organizer-Id header from allowed origins", async () => {
  const app = createTestApp(async () => buildMembership());
  const res = await request(app)
    .options("/test")
    .set("Origin", "http://localhost:3000")
    .set("Access-Control-Request-Method", "GET")
    .set("Access-Control-Request-Headers", "authorization, x-organizer-id");

  assert.equal(res.status, 200);
  assert.equal(res.headers["access-control-allow-origin"], "http://localhost:3000");
  assert.match(
    (res.headers["access-control-allow-headers"] ?? "").toLowerCase(),
    /x-organizer-id/,
  );
});
