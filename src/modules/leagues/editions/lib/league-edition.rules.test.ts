import test from "node:test";
import assert from "node:assert/strict";
import { adminActor, buildAppActor } from "../../../../authz/actor.ts";
import {
  effectiveMinPlayersPerTeam,
  evaluateActiveRequirements,
  evaluateEditionCapacityLimits,
  evaluateEditionDelete,
  evaluateRegistrationModeChange,
  evaluateRosterPlayerLimit,
  isEditionFull,
  remainingEditionSlots,
} from "./league-edition.rules.ts";
import {
  evaluateRegister,
  evaluateUnregister,
} from "../league-editions.policy.ts";

test("isEditionFull & remainingEditionSlots handle null and numeric limits", () => {
  assert.equal(isEditionFull(100, null), false);
  assert.equal(remainingEditionSlots(100, null), null);

  assert.equal(isEditionFull(15, 16), false);
  assert.equal(remainingEditionSlots(15, 16), 1);

  assert.equal(isEditionFull(16, 16), true);
  assert.equal(remainingEditionSlots(16, 16), 0);

  assert.equal(isEditionFull(18, 16), true);
  assert.equal(remainingEditionSlots(18, 16), 0);
});

test("evaluateActiveRequirements respects custom minPlayersPerTeam", () => {
  assert.equal(effectiveMinPlayersPerTeam(null), 1);
  assert.equal(effectiveMinPlayersPerTeam(6), 6);

  assert.deepEqual(evaluateActiveRequirements([6, 6], 6), { ok: true });
  assert.deepEqual(evaluateActiveRequirements([6, 5], 6), {
    ok: false,
    reason: "TEAM_WITHOUT_PLAYERS",
    minPlayers: 6,
  });
  assert.deepEqual(evaluateActiveRequirements([6], 6), {
    ok: false,
    reason: "MIN_TEAMS",
    minPlayers: 6,
  });
});

test("evaluateEditionDelete blocks when edition has pending requests", () => {
  assert.deepEqual(
    evaluateEditionDelete({
      status: "REGISTRATION",
      activeTeams: 0,
      gameCount: 0,
      hasBracket: false,
      pendingRequestsCount: 2,
    }),
    { allowed: false, reason: "HAS_PENDING_REQUESTS" },
  );
  assert.deepEqual(
    evaluateEditionDelete({
      status: "REGISTRATION",
      activeTeams: 0,
      gameCount: 0,
      hasBracket: false,
      pendingRequestsCount: 0,
    }),
    { allowed: true },
  );
});

test("evaluateRegistrationModeChange blocks mode switch when pending requests exist", () => {
  assert.deepEqual(
    evaluateRegistrationModeChange({
      currentMode: "APPROVAL_REQUIRED",
      nextMode: "OPEN",
      pendingRequestsCount: 1,
    }),
    { allowed: false, reason: "HAS_PENDING_REQUESTS" },
  );
  assert.deepEqual(
    evaluateRegistrationModeChange({
      currentMode: "APPROVAL_REQUIRED",
      nextMode: "APPROVAL_REQUIRED",
      pendingRequestsCount: 3,
    }),
    { allowed: true },
  );
  assert.deepEqual(
    evaluateRegistrationModeChange({
      currentMode: "APPROVAL_REQUIRED",
      nextMode: "OPEN",
      pendingRequestsCount: 0,
    }),
    { allowed: true },
  );
});

test("evaluateEditionCapacityLimits prevents lowering limits below current counts or min", () => {
  assert.deepEqual(
    evaluateEditionCapacityLimits({
      maxTeams: 4,
      activeTeams: 5,
      minPlayersPerTeam: null,
      maxPlayersPerTeam: null,
      maxCurrentTeamPlayers: 0,
    }),
    { allowed: false, reason: "MAX_TEAMS_BELOW_CURRENT" },
  );
  assert.deepEqual(
    evaluateEditionCapacityLimits({
      maxTeams: 10,
      activeTeams: 5,
      minPlayersPerTeam: 6,
      maxPlayersPerTeam: 5,
      maxCurrentTeamPlayers: 4,
    }),
    { allowed: false, reason: "MAX_PLAYERS_BELOW_MIN" },
  );
  assert.deepEqual(
    evaluateEditionCapacityLimits({
      maxTeams: 10,
      activeTeams: 5,
      minPlayersPerTeam: 5,
      maxPlayersPerTeam: 8,
      maxCurrentTeamPlayers: 9,
    }),
    { allowed: false, reason: "MAX_PLAYERS_BELOW_CURRENT" },
  );
  assert.deepEqual(
    evaluateEditionCapacityLimits({
      maxTeams: 10,
      activeTeams: 5,
      minPlayersPerTeam: 5,
      maxPlayersPerTeam: 12,
      maxCurrentTeamPlayers: 9,
    }),
    { allowed: true },
  );
});

test("evaluateRosterPlayerLimit enforces maxPlayersPerTeam", () => {
  assert.deepEqual(
    evaluateRosterPlayerLimit({
      currentPlayers: 10,
      addingPlayers: 3,
      maxPlayersPerTeam: 12,
    }),
    { allowed: false, reason: "ROSTER_CAPACITY_FULL" },
  );
  assert.deepEqual(
    evaluateRosterPlayerLimit({
      currentPlayers: 10,
      addingPlayers: 2,
      maxPlayersPerTeam: 12,
    }),
    { allowed: true },
  );
});

test("evaluateRegister enforces CAPACITY_FULL for both managers and admins, while evaluateUnregister stays allowed", () => {
  const manager = buildAppActor(1, {
    managerRows: [{ organizationId: 10 }],
    memberRows: [],
  });
  const admin = adminActor(99);
  const fullState = {
    status: "REGISTRATION" as const,
    rosterDeadline: null,
    maxTeams: 8,
    activeTeamsCount: 8,
  };

  assert.deepEqual(evaluateRegister(manager, fullState, 10), {
    allowed: false,
    reason: "CAPACITY_FULL",
  });
  assert.deepEqual(evaluateRegister(admin, fullState, 10), {
    allowed: false,
    reason: "CAPACITY_FULL",
  });
  assert.deepEqual(
    evaluateUnregister(manager, fullState, 10, { hasGames: false }),
    { allowed: true },
  );
});
