import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyReminderWindow,
  rosterDeadlineEndUtc,
} from "./league-edition.lifecycle.ts";

test("classifyReminderWindow distinguishes >48h, 48H, 24H, and expired", () => {
  // Deadline day 2026-12-20 -> closes at 2026-12-20T23:59:59.999+03:30 = 2026-12-20T20:29:59.999Z
  const deadline = new Date("2026-12-20T12:00:00.000Z");
  const end = rosterDeadlineEndUtc(deadline).getTime();

  // 49 hours before end -> NONE
  assert.equal(
    classifyReminderWindow(deadline, new Date(end - 49 * 3600 * 1000)),
    "NONE",
  );
  // 47 hours before end -> 48H
  assert.equal(
    classifyReminderWindow(deadline, new Date(end - 47 * 3600 * 1000)),
    "48H",
  );
  // 24 hours before end -> 24H
  assert.equal(
    classifyReminderWindow(deadline, new Date(end - 24 * 3600 * 1000)),
    "24H",
  );
  // 1 hour before end -> 24H
  assert.equal(
    classifyReminderWindow(deadline, new Date(end - 1 * 3600 * 1000)),
    "24H",
  );
  // Past end -> NONE
  assert.equal(
    classifyReminderWindow(deadline, new Date(end + 1000)),
    "NONE",
  );
  assert.equal(classifyReminderWindow(null, new Date()), "NONE");
});
