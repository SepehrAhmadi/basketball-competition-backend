import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSeriesStatusChange } from "./league-series.rules.ts";

test("series can be deactivated without open editions", () => {
  assert.deepEqual(
    evaluateSeriesStatusChange({ to: "INACTIVE", openEditionCount: 0 }),
    { allowed: true },
  );
});

test("series cannot be deactivated with open editions", () => {
  assert.deepEqual(
    evaluateSeriesStatusChange({ to: "INACTIVE", openEditionCount: 1 }),
    { allowed: false, reason: "HAS_OPEN_EDITION" },
  );
});

test("series can always be activated", () => {
  assert.deepEqual(
    evaluateSeriesStatusChange({ to: "ACTIVE", openEditionCount: 5 }),
    { allowed: true },
  );
});
