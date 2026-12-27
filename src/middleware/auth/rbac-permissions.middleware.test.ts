import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import errorHandler from "../errorHandler.ts";
import { createResolveOrganizerContext } from "./resolveOrganizerContext.middleware.ts";
import verifyOrganizerPermission from "./verifyOrganizerPermission.middleware.ts";
import {
  createResolvePlatformAdminContext,
  requirePlatformSuperAdmin,
} from "./resolvePlatformAdminContext.middleware.ts";
import verifyPlatformPermission from "./verifyPlatformPermission.middleware.ts";
import type { OrganizerMembershipRecord } from "../../authz/organizer-context.ts";
import type { PlatformAdminRecord } from "../../authz/platform-admin-context.ts";
import { PLATFORM_PERMISSION_CODES } from "../../shared/permissions/platform.permissions.ts";

function buildOrganizerMembership(
  overrides: Partial<OrganizerMembershipRecord> = {},
): OrganizerMembershipRecord {
  return {
    id: 1,
    isOwner: false,
    status: "ACTIVE",
    organizer: {
      id: 7,
      name: "Test Organizer",
      slug: "test-org",
      organizerType: "INDEPENDENT",
      entityKind: "LEGAL_ENTITY",
      verificationBadge: "NONE",
      autoApproveLeagues: false,
      status: "ACTIVE",
    },
    roles: [],
    ...overrides,
  };
}

function buildPlatformAdmin(
  overrides: Partial<PlatformAdminRecord> = {},
): PlatformAdminRecord {
  return {
    id: 1,
    userId: 99,
    isSuperAdmin: false,
    status: "ACTIVE",
    roles: [],
    ...overrides,
  };
}

test("verifyOrganizerPermission allows OWNER regardless of assigned roles", async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = 10;
    next();
  });
  app.put(
    "/settings",
    createResolveOrganizerContext(async () =>
      buildOrganizerMembership({ isOwner: true, roles: [] }),
    ),
    verifyOrganizerPermission("organizer.settings.update"),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  app.use(errorHandler);

  const res = await request(app).put("/settings").set("X-Organizer-Id", "7");
  assert.equal(res.status, 200);
});

test("verifyOrganizerPermission checks multi-role union + expanded implied permissions", async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = 10;
    next();
  });
  const resolve = createResolveOrganizerContext(async () =>
    buildOrganizerMembership({
      roles: [
        {
          organizerRole: {
            id: 1,
            name: "Scorer",
            permissions: [{ permission: "games.result" }],
          },
        },
        {
          organizerRole: {
            id: 2,
            name: "HR",
            permissions: [{ permission: "organizer.members.manage" }],
          },
        },
      ],
    }),
  );

  // Implied read via games.result -> league-roster.view
  app.get(
    "/roster",
    resolve,
    verifyOrganizerPermission("league-roster.view"),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  // Multi-permission ANY-of check (organizer.roles.view is implied by organizer.members.manage)
  app.get(
    "/roles",
    resolve,
    verifyOrganizerPermission("organizer.roles.manage", "organizer.roles.view"),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  // Denied permission
  app.delete(
    "/seasons",
    resolve,
    verifyOrganizerPermission("seasons.delete"),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  app.use(errorHandler);

  const r1 = await request(app).get("/roster").set("X-Organizer-Id", "7");
  assert.equal(r1.status, 200);

  const r2 = await request(app).get("/roles").set("X-Organizer-Id", "7");
  assert.equal(r2.status, 200);

  const r3 = await request(app).delete("/seasons").set("X-Organizer-Id", "7");
  assert.equal(r3.status, 403);
});

test("resolvePlatformAdminContext & verifyPlatformPermission enforce pure multi-role RBAC", async () => {
  const app = express();
  app.use((req, _res, next) => {
    req.userId = 99;
    next();
  });

  const resolve = createResolvePlatformAdminContext(async () =>
    buildPlatformAdmin({
      roles: [
        {
          platformRole: {
            id: 1,
            name: "Support",
            permissions: [{ permission: "ops.impersonate" }],
          },
        },
      ],
    }),
  );

  // ops.impersonate implies ops.organizers.view
  app.get(
    "/ops/organizers",
    resolve,
    verifyPlatformPermission("ops.organizers.view"),
    (req, res) => res.status(200).json({ ctx: req.platformAdminContext }),
  );
  app.post(
    "/ops/billing",
    resolve,
    verifyPlatformPermission("ops.billing.manage"),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  app.post(
    "/ops/super-only",
    resolve,
    requirePlatformSuperAdmin,
    (_req, res) => res.status(200).json({ ok: true }),
  );
  app.use(errorHandler);

  const okRes = await request(app).get("/ops/organizers");
  assert.equal(okRes.status, 200);
  assert.ok(okRes.body.ctx.permissions.includes("ops.impersonate"));
  assert.ok(okRes.body.ctx.permissions.includes("ops.organizers.view"));

  const deniedBilling = await request(app).post("/ops/billing");
  assert.equal(deniedBilling.status, 403);

  const deniedSuper = await request(app).post("/ops/super-only");
  assert.equal(deniedSuper.status, 403);
});

test("platform super admin bypasses permission checks and suspended/non-admin is blocked", async () => {
  const superApp = express();
  superApp.use((req, _res, next) => {
    req.userId = 1;
    next();
  });
  superApp.get(
    "/ops/any",
    createResolvePlatformAdminContext(async () =>
      buildPlatformAdmin({ isSuperAdmin: true }),
    ),
    requirePlatformSuperAdmin,
    verifyPlatformPermission("ops.billing.manage"),
    (req, res) => res.status(200).json({ ctx: req.platformAdminContext }),
  );
  superApp.use(errorHandler);

  const superRes = await request(superApp).get("/ops/any");
  assert.equal(superRes.status, 200);
  assert.equal(
    superRes.body.ctx.permissions.length,
    PLATFORM_PERMISSION_CODES.length,
  );

  const suspendedApp = express();
  suspendedApp.use((req, _res, next) => {
    req.userId = 2;
    next();
  });
  suspendedApp.get(
    "/ops/any",
    createResolvePlatformAdminContext(async () =>
      buildPlatformAdmin({ status: "SUSPENDED", isSuperAdmin: true }),
    ),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  suspendedApp.use(errorHandler);

  const suspendedRes = await request(suspendedApp).get("/ops/any");
  assert.equal(suspendedRes.status, 403);

  const nonAdminApp = express();
  nonAdminApp.use((req, _res, next) => {
    req.userId = 3;
    next();
  });
  nonAdminApp.get(
    "/ops/any",
    createResolvePlatformAdminContext(async () => null),
    (_req, res) => res.status(200).json({ ok: true }),
  );
  nonAdminApp.use(errorHandler);

  const nonAdminRes = await request(nonAdminApp).get("/ops/any");
  assert.equal(nonAdminRes.status, 403);
});
