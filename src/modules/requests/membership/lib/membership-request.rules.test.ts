import test from "node:test";
import assert from "node:assert/strict";
import {
  MEMBERSHIP_REQUEST_TTL_DAYS,
  buildPendingKey,
  computeExpiresAt,
  isRequestExpired,
  remainingDays,
} from "./membership-request.rules.ts";

test("buildPendingKey produces deterministic composite key", () => {
  assert.equal(
    buildPendingKey("TEAM_INVITE", 12, 3, 45, "PLAYER"),
    "TEAM_INVITE:12:3:45:PLAYER",
  );
  assert.equal(
    buildPendingKey("TEAM_INVITE", 12, 3, 45, "COACH"),
    "TEAM_INVITE:12:3:45:COACH",
  );
});

test("computeExpiresAt adds exactly 7 days", () => {
  const base = new Date("2026-12-01T10:00:00.000Z");
  const expires = computeExpiresAt(base);
  const diffDays = (expires.getTime() - base.getTime()) / (24 * 60 * 60 * 1000);
  assert.equal(diffDays, MEMBERSHIP_REQUEST_TTL_DAYS);
  assert.equal(diffDays, 7);
});

test("isRequestExpired handles status, expiresAt, and season state", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const openSeason = {
    isActive: true,
    endDate: new Date("2027-03-01T12:00:00.000Z"),
  };
  const closedSeasonByFlag = {
    isActive: false,
    endDate: new Date("2027-03-01T12:00:00.000Z"),
  };
  const closedSeasonByDate = {
    isActive: true,
    endDate: new Date("2026-12-09T00:00:00.000Z"),
  };

  assert.equal(
    isRequestExpired(
      { status: "EXPIRED", expiresAt: new Date("2026-12-20T00:00:00.000Z") },
      openSeason,
      now,
    ),
    true,
  );
  assert.equal(
    isRequestExpired(
      { status: "ACCEPTED", expiresAt: new Date("2026-12-01T00:00:00.000Z") },
      closedSeasonByFlag,
      now,
    ),
    false,
  );
  assert.equal(
    isRequestExpired(
      { status: "PENDING", expiresAt: new Date("2026-12-10T12:00:00.000Z") },
      openSeason,
      now,
    ),
    true,
  );
  assert.equal(
    isRequestExpired(
      { status: "PENDING", expiresAt: new Date("2026-12-15T12:00:00.000Z") },
      openSeason,
      now,
    ),
    false,
  );
  assert.equal(
    isRequestExpired(
      { status: "PENDING", expiresAt: new Date("2026-12-15T12:00:00.000Z") },
      closedSeasonByFlag,
      now,
    ),
    true,
  );
  assert.equal(
    isRequestExpired(
      { status: "PENDING", expiresAt: new Date("2026-12-15T12:00:00.000Z") },
      closedSeasonByDate,
      now,
    ),
    true,
  );
});

test("remainingDays rounds up positive differences and clamps <=0 to 0", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  assert.equal(remainingDays(null, now), null);
  assert.equal(remainingDays(new Date("2026-12-10T11:00:00.000Z"), now), 0);
  assert.equal(remainingDays(new Date("2026-12-10T12:00:00.000Z"), now), 0);
  assert.equal(remainingDays(new Date("2026-12-10T13:00:00.000Z"), now), 1);
  assert.equal(remainingDays(new Date("2026-12-17T12:00:00.000Z"), now), 7);
});
