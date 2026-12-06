import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSeasonDelete, evaluateSeasonStatusChange } from "./season.rules.ts";

test("in-use seasons cannot be deleted", () => {
  assert.deepEqual(evaluateSeasonDelete({ inUse: true }), {
    allowed: false,
    reason: "IN_USE",
  });
});

test("unused seasons can be deleted", () => {
  assert.deepEqual(evaluateSeasonDelete({ inUse: false }), { allowed: true });
});

test("in-use seasons cannot be deactivated", () => {
  assert.deepEqual(evaluateSeasonStatusChange({ to: false, inUse: true }), {
    allowed: false,
    reason: "IN_USE",
  });
});

test("seasons can always be activated", () => {
  assert.deepEqual(evaluateSeasonStatusChange({ to: true, inUse: true }), {
    allowed: true,
  });
});
