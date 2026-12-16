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
const SEASON_ID = 30;

const OPEN_SEASON = {
  isActive: true,
  endDate: new Date("2027-06-01T00:00:00.000Z"),
};
const CLOSED_SEASON = {
  isActive: false,
  endDate: new Date("2027-06-01T00:00:00.000Z"),
};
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
      seasonId: SEASON_ID,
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
      seasonId: SEASON_ID,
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
      seasonId: SEASON_ID,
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
      seasonId: SEASON_ID,
      role: "COACH",
      isHeadCoach: true,
      seasonEditable: true,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(headCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "COACH",
      isHeadCoach: true,
      seasonEditable: true,
    }),
    { allowed: false, reason: "HEAD_COACH_FORBIDDEN" },
  );

  assert.equal(
    canCreateInvite(headCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "COACH",
      isHeadCoach: false,
      seasonEditable: true,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "COACH",
      isHeadCoach: false,
      seasonEditable: true,
    }),
    { allowed: false, reason: "COACH_ONLY_PLAYER" },
  );

  assert.equal(
    canCreateInvite(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "PLAYER",
      isHeadCoach: false,
      seasonEditable: true,
    }),
    true,
  );

  assert.deepEqual(
    evaluateCreateInvite(playerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "PLAYER",
      isHeadCoach: false,
      seasonEditable: true,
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
    seasonId: SEASON_ID,
    requestedByUserId: 3,
    role: "PLAYER" as const,
    isHeadCoach: false,
  };

  const managerSentHeadCoachInvite = {
    status: "PENDING",
    expiresAt: FUTURE_EXPIRY,
    organizationId: ORG_ID,
    teamId: TEAM_ID,
    seasonId: SEASON_ID,
    requestedByUserId: 1,
    role: "COACH" as const,
    isHeadCoach: true,
  };

  assert.equal(canCancelRequest(managerActor, coachSentPlayerInvite, OPEN_SEASON, NOW), true);
  assert.equal(canCancelRequest(headCoachActor, coachSentPlayerInvite, OPEN_SEASON, NOW), true);
  assert.equal(canCancelRequest(assistantCoachActor, coachSentPlayerInvite, OPEN_SEASON, NOW), true);
  assert.equal(canCancelRequest(playerActor, coachSentPlayerInvite, OPEN_SEASON, NOW), false);

  // Head coach cannot cancel a head-coach invite created by manager
  assert.equal(canCancelRequest(headCoachActor, managerSentHeadCoachInvite, OPEN_SEASON, NOW), false);
  assert.equal(canCancelRequest(managerActor, managerSentHeadCoachInvite, OPEN_SEASON, NOW), true);

  // Non-pending cannot be canceled
  assert.equal(
    canCancelRequest(
      managerActor,
      { ...coachSentPlayerInvite, status: "REJECTED" },
      OPEN_SEASON,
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

  assert.deepEqual(canRespondRequest(targetPlayerActor, req, OPEN_SEASON, NOW), {
    accept: true,
    reject: true,
  });
  assert.deepEqual(canRespondRequest(managerActor, req, OPEN_SEASON, NOW), {
    accept: false,
    reject: false,
  });
  assert.deepEqual(canRespondRequest(guestActor, req, OPEN_SEASON, NOW), {
    accept: false,
    reject: false,
  });
  assert.deepEqual(canRespondRequest(targetPlayerActor, req, CLOSED_SEASON, NOW), {
    accept: false,
    reject: false,
  });
});

test("resolveTeamRequestsVisibility scopes coach and player visibility accurately", () => {
  assert.deepEqual(
    resolveTeamRequestsVisibility(managerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
    }),
    { allowed: true },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
      role: "COACH",
    }),
    { allowed: false },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(assistantCoachActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
    }),
    { allowed: true, forcedRole: "PLAYER" },
  );

  assert.deepEqual(
    resolveTeamRequestsVisibility(playerActor, {
      organizationId: ORG_ID,
      teamId: TEAM_ID,
      seasonId: SEASON_ID,
    }),
    { allowed: false },
  );
});
