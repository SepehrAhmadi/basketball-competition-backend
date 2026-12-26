import test from "node:test";
import assert from "node:assert/strict";
import { buildAppActor, guestActor } from "../../../authz/actor.ts";
import {
  canCancelRequest,
  canCreateInvite,
  canRespondRequest,
  evaluateCreateInvite,
  resolveTeamRequestsVisibility,
} from "./membership-requests.policy.ts";

const ORG_ID = 10;
const TEAM_ID = 20;

const NOW = new Date("2026-12-14T10:00:00.000Z");
const FUTURE_EXPIRY = new Date("2026-12-21T10:00:00.000Z");

const managerActor = buildAppActor(1, {
  managerRows: [{ organizationId: ORG_ID }],
  memberRows: [],
});

const headCoachActor = buildAppActor(2, {
  managerRows: [],
  memberRows: [
    {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: true,
    },
  ],
});

const assistantCoachActor = buildAppActor(3, {
  managerRows: [],
  memberRows: [
    {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: false,
    },
  ],
});

const playerActor = buildAppActor(4, {
  managerRows: [],
  memberRows: [
    {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "PLAYER",
      isHeadCoach: false,
    },
  ],
});

const targetPlayerActor = buildAppActor(99, {
  managerRows: [],
  memberRows: [],
});

test("canCreateInvite enforces hierarchy for manager, head coach, coach, and player", () => {
  assert.equal(
    canCreateInvite(managerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: true,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(headCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: true,
    }),
    { allowed: false, reason: "HEAD_COACH_FORBIDDEN" },
  );

  assert.equal(
    canCreateInvite(headCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: false,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
      isHeadCoach: false,
    }),
    { allowed: false, reason: "COACH_ONLY_PLAYER" },
  );

  assert.equal(
    canCreateInvite(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "PLAYER",
      isHeadCoach: false,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(playerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "PLAYER",
      isHeadCoach: false,
    }),
    { allowed: false, reason: "NOT_AUTHORIZED" },
  );
});

test("canCancelRequest respects manager override, head coach boundary, and requester", () => {
  const coachSentPlayerInvite = {
    status: "PENDING",
    expiresAt: FUTURE_EXPIRY,
    organizationId: ORG_ID,
    teamId: TEAM_ID,
    requestedByUserId: 3,
    role: "PLAYER" as const,
    isHeadCoach: false,
  };

  const managerSentHeadCoachInvite = {
    status: "PENDING",
    expiresAt: FUTURE_EXPIRY,
    organizationId: ORG_ID,
    teamId: TEAM_ID,
    requestedByUserId: 1,
    role: "COACH" as const,
    isHeadCoach: true,
  };

  assert.equal(canCancelRequest(managerActor, coachSentPlayerInvite, NOW), true);
  assert.equal(canCancelRequest(headCoachActor, coachSentPlayerInvite, NOW), true);
  assert.equal(canCancelRequest(assistantCoachActor, coachSentPlayerInvite, NOW), true);
  assert.equal(canCancelRequest(playerActor, coachSentPlayerInvite, NOW), false);

  assert.equal(canCancelRequest(headCoachActor, managerSentHeadCoachInvite, NOW), false);
  assert.equal(canCancelRequest(managerActor, managerSentHeadCoachInvite, NOW), true);

  assert.equal(
    canCancelRequest(
      managerActor,
      { ...coachSentPlayerInvite, status: "REJECTED" },
      NOW,
    ),
    false,
  );
});

test("canRespondRequest allows only targetUser on active non-expired PENDING requests", () => {
  const req = {
    status: "PENDING",
    expiresAt: FUTURE_EXPIRY,
    targetUserId: 99,
  };

  assert.deepEqual(canRespondRequest(targetPlayerActor, req, NOW), {
    accept: true,
    reject: true,
  });
  assert.deepEqual(canRespondRequest(managerActor, req, NOW), {
    accept: false,
    reject: false,
  });
  assert.deepEqual(canRespondRequest(guestActor, req, NOW), {
    accept: false,
    reject: false,
  });
  assert.deepEqual(
    canRespondRequest(
      targetPlayerActor,
      { ...req, expiresAt: new Date("2026-12-01T00:00:00.000Z") },
      NOW,
    ),
    { accept: false, reject: false },
  );
});

test("resolveTeamRequestsVisibility scopes coach and player visibility accurately", () => {
  assert.deepEqual(
    resolveTeamRequestsVisibility(managerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
    }),
    { allowed: true },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      role: "COACH",
    }),
    { allowed: false },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
    }),
    { allowed: true, forcedRole: "PLAYER" },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(playerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
    }),
    { allowed: false },
  );
});
