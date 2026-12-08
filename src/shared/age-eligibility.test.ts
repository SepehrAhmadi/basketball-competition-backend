import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isPlayerAgeEligible } from "./age-eligibility.ts";

describe("isPlayerAgeEligible", () => {
  const minBirthDate = new Date("2010-01-01T00:00:00.000Z");

  it("returns BIRTH_DATE_MISSING when birthDate is null", () => {
    assert.deepEqual(isPlayerAgeEligible(null, minBirthDate), {
      ok: false,
      reason: "BIRTH_DATE_MISSING",
    });
  });

  it("returns TOO_OLD when birthDate is earlier than minBirthDate", () => {
    const older = new Date("2009-12-31T00:00:00.000Z");
    assert.deepEqual(isPlayerAgeEligible(older, minBirthDate), {
      ok: false,
      reason: "TOO_OLD",
    });
  });

  it("returns ok when birthDate equals minBirthDate", () => {
    const exact = new Date("2010-01-01T00:00:00.000Z");
    assert.deepEqual(isPlayerAgeEligible(exact, minBirthDate), { ok: true });
  });

  it("returns ok when birthDate is after minBirthDate", () => {
    const younger = new Date("2011-05-15T00:00:00.000Z");
    assert.deepEqual(isPlayerAgeEligible(younger, minBirthDate), { ok: true });
  });
});
