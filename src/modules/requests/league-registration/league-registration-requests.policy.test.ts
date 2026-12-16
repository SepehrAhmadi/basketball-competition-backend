import test from "node:test";
import assert from "node:assert/strict";
import { adminActor, buildAppActor, guestActor } from "../../../authz/actor.ts";
import {
  canCancelLeagueRegistrationRequest,
  evaluateCreateRegistrationRequest,
} from "./league-registration-requests.policy.ts";

const manager = buildAppActor(1, {
  managerRows: [{ organizationId: 10 }],
  memberRows: [],
});
const outsider = buildAppActor(2, {
  managerRows: [{ organizationId: 20 }],
  memberRows: [],
});
const admin = adminActor(99);

test("evaluateCreateRegistrationRequest enforces ownership, status, window, and capacity", () => {
  const openState = {
    status: "REGISTRATION" as const,
    rosterDeadline: null,
    maxTeams: 10,
    activeTeamsCount: 5,
  };
  assert.deepEqual(evaluateCreateRegistrationRequest(manager, openState, 10), {
    allowed: true,
  });
  assert.deepEqual(evaluateCreateRegistrationRequest(outsider, openState, 10), {
    allowed: false,
    reason: "NOT_AUTHORIZED",
  });
  assert.deepEqual(
    evaluateCreateRegistrationRequest(
      manager,
      { ...openState, activeTeamsCount: 10 },
      10,
    ),
    { allowed: false, reason: "CAPACITY_FULL" },
  );
});

test("canCancelLeagueRegistrationRequest allows only manager of org or admin on PENDING", () => {
  const pendingReq = { status: "PENDING", organizationId: 10 };
  assert.equal(canCancelLeagueRegistrationRequest(manager, pendingReq), true);
  assert.equal(canCancelLeagueRegistrationRequest(admin, pendingReq), true);
  assert.equal(canCancelLeagueRegistrationRequest(outsider, pendingReq), false);
  assert.equal(canCancelLeagueRegistrationRequest(guestActor, pendingReq), false);
  assert.equal(
    canCancelLeagueRegistrationRequest(manager, {
      ...pendingReq,
      status: "APPROVED",
    }),
    false,
  );
});
