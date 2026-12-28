import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  organizerScope,
  organizerWhere,
} from "./tenant-scope.ts";
import AppError from "../utils/appError.ts";

test("organizerScope accepts positive safe integers", () => {
  const scope = organizerScope(7);
  assert.deepEqual(scope, { mode: "ORGANIZER", organizerId: 7 });
  assert.equal(organizerIdFromScope(scope), 7);
  assert.deepEqual(organizerWhere(scope), { organizerId: 7 });
});

test("organizerScope rejects non-positive, fractional, and non-finite IDs", () => {
  for (const badId of [0, -1, -100, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => organizerScope(badId),
      (err: unknown) => err instanceof AppError && err.statusCode === 400,
      `Expected AppError(400) for ${String(badId)}`,
    );
  }
});

test("LEGACY_ADMIN_SCOPE yields no organizerId filter", () => {
  assert.equal(LEGACY_ADMIN_SCOPE.mode, "LEGACY_ADMIN");
  assert.equal(organizerIdFromScope(LEGACY_ADMIN_SCOPE), undefined);
  assert.deepEqual(organizerWhere(LEGACY_ADMIN_SCOPE), {});
});
