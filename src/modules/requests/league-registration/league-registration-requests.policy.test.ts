import test from "node:test";
import assert from "node:assert/strict";
import { adminActor, buildAppActor, guestActor } from "../../../authz/actor.ts";
import {
  canAcceptLeagueInvite,
  canCancelLeagueRegistrationRequest,
  canRejectLeagueInvite,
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

test("canCancelLeagueRegistrationRequest respects direction and ownership", () => {
  const clubReq = {
    status: "PENDING",
    direction: "CLUB_REQUEST" as const,
    organizationId: 10,
  };
  assert.equal(canCancelLeagueRegistrationRequest(manager, clubReq), true);
  assert.equal(canCancelLeagueRegistrationRequest(admin, clubReq), true);
  assert.equal(canCancelLeagueRegistrationRequest(outsider, clubReq), false);
  assert.equal(canCancelLeagueRegistrationRequest(guestActor, clubReq), false);
  assert.equal(
    canCancelLeagueRegistrationRequest(manager, {
      ...clubReq,
      status: "APPROVED",
    }),
    false,
  );

  const inviteReq = {
    status: "PENDING",
    direction: "ORGANIZER_INVITE" as const,
    organizationId: 10,
  };
  assert.equal(canCancelLeagueRegistrationRequest(manager, inviteReq), false);
  assert.equal(canCancelLeagueRegistrationRequest(outsider, inviteReq), false);
  assert.equal(canCancelLeagueRegistrationRequest(admin, inviteReq), true);
  assert.equal(
    canCancelLeagueRegistrationRequest(admin, {
      ...inviteReq,
      status: "CANCELED",
    }),
    false,
  );
});

test("canAcceptLeagueInvite and canRejectLeagueInvite allow only club manager on PENDING ORGANIZER_INVITE", () => {
  const inviteReq = {
    status: "PENDING",
    direction: "ORGANIZER_INVITE" as const,
    organizationId: 10,
  };
  assert.equal(canAcceptLeagueInvite(manager, inviteReq), true);
  assert.equal(canRejectLeagueInvite(manager, inviteReq), true);
  assert.equal(canAcceptLeagueInvite(outsider, inviteReq), false);
  assert.equal(canAcceptLeagueInvite(admin, inviteReq), false);
  assert.equal(canAcceptLeagueInvite(guestActor, inviteReq), false);

  const clubReq = { ...inviteReq, direction: "CLUB_REQUEST" as const };
  assert.equal(canAcceptLeagueInvite(manager, clubReq), false);
  assert.equal(canRejectLeagueInvite(manager, clubReq), false);

  const approvedInvite = { ...inviteReq, status: "APPROVED" };
  assert.equal(canAcceptLeagueInvite(manager, approvedInvite), false);
  assert.equal(canRejectLeagueInvite(manager, approvedInvite), false);
});
