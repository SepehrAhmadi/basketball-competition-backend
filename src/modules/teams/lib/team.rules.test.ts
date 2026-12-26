import test from "node:test";
import assert from "node:assert/strict";
import { getMemberLeaveDenial } from "./team.rules.ts";

const baseInput = {
  inActiveLeague: false,
  inRegistrationLeague: false,
  isHeadCoach: false,
  activeCoachCount: 1,
};

test("getMemberLeaveDenial allows player and regular coach (even sole coach) when not locked", () => {
  assert.equal(getMemberLeaveDenial(baseInput), null);
  assert.equal(
    getMemberLeaveDenial({ ...baseInput, isHeadCoach: false, activeCoachCount: 1 }),
    null,
  );
});

test("getMemberLeaveDenial enforces head coach sole-coach rule", () => {
  assert.equal(
    getMemberLeaveDenial({ ...baseInput, isHeadCoach: true, activeCoachCount: 1 }),
    "LAST_HEAD_COACH",
  );
  assert.equal(
    getMemberLeaveDenial({ ...baseInput, isHeadCoach: true, activeCoachCount: 2 }),
    null,
  );
});

test("getMemberLeaveDenial enforces active and registration league roster locks", () => {
  assert.equal(
    getMemberLeaveDenial({ ...baseInput, inActiveLeague: true }),
    "IN_ACTIVE_LEAGUE",
  );
  assert.equal(
    getMemberLeaveDenial({ ...baseInput, inRegistrationLeague: true }),
    "IN_REGISTRATION_LEAGUE",
  );
});
