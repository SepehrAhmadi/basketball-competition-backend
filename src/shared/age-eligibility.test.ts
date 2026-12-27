import test from "node:test";
import assert from "node:assert/strict";
import { isPlayerAgeEligible } from "./age-eligibility.ts";

test("isPlayerAgeEligible allows everyone when minBirthDate is null", () => {
  assert.deepEqual(isPlayerAgeEligible(null, null), { ok: true });
  assert.deepEqual(isPlayerAgeEligible(new Date("1980-01-01"), null), { ok: true });
});

test("isPlayerAgeEligible enforces minBirthDate when provided", () => {
  const cutoff = new Date("2010-01-01T00:00:00.000Z");

  assert.deepEqual(isPlayerAgeEligible(null, cutoff), {
    ok: false,
    reason: "BIRTH_DATE_MISSING",
  });
  assert.deepEqual(
    isPlayerAgeEligible(new Date("2009-12-31T00:00:00.000Z"), cutoff),
    { ok: false, reason: "TOO_OLD" },
  );
  assert.deepEqual(
    isPlayerAgeEligible(new Date("2010-01-01T00:00:00.000Z"), cutoff),
    { ok: true },
  );
  assert.deepEqual(
    isPlayerAgeEligible(new Date("2012-06-15T00:00:00.000Z"), cutoff),
    { ok: true },
  );
});
