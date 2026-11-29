import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateSeriesDelete } from "./league-series.rules.ts";

describe("evaluateSeriesDelete", () => {
  it("allows deletion when there are no editions", () => {
    assert.deepEqual(evaluateSeriesDelete(0), { allowed: true });
  });

  it("blocks deletion when editions exist", () => {
    assert.deepEqual(evaluateSeriesDelete(1), {
      allowed: false,
      reason: "HAS_EDITIONS",
    });
    assert.deepEqual(evaluateSeriesDelete(5), {
      allowed: false,
      reason: "HAS_EDITIONS",
    });
  });
});
