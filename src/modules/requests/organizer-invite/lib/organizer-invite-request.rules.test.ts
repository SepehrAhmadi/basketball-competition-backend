import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOrganizerInvitePendingKey,
  computeOrganizerInviteExpiresAt,
  isOrganizerInviteExpired,
  ORGANIZER_INVITE_TTL_DAYS,
  remainingOrganizerInviteDays,
} from "./organizer-invite-request.rules.ts";

test("organizer invite pendingKey and 7-day expiry helpers behave consistently", () => {
  assert.equal(
    buildOrganizerInvitePendingKey(7, 42),
    "ORGANIZER_INVITE:7:42",
  );

  const now = new Date("2026-12-27T12:00:00.000Z");
  const expiresAt = computeOrganizerInviteExpiresAt(now);
  assert.equal(
    remainingOrganizerInviteDays(expiresAt, now),
    ORGANIZER_INVITE_TTL_DAYS,
  );
  assert.equal(
    isOrganizerInviteExpired({ status: "PENDING", expiresAt }, now),
    false,
  );

  const afterExpiry = new Date(expiresAt.getTime() + 1000);
  assert.equal(
    isOrganizerInviteExpired({ status: "PENDING", expiresAt }, afterExpiry),
    true,
  );
  assert.equal(remainingOrganizerInviteDays(expiresAt, afterExpiry), 0);
  assert.equal(
    isOrganizerInviteExpired({ status: "ACCEPTED", expiresAt }, afterExpiry),
    false,
  );
});
