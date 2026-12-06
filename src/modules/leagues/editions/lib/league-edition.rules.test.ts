import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateActiveRequirements,
  evaluateEditionDelete,
  evaluateEditionStatusChange,
  isPlayerAgeEligible,
} from "./league-edition.rules.ts";

// --- isPlayerAgeEligible ---

test("isPlayerAgeEligible rejects missing birth date", () => {
  const minBirthDate = new Date("2010-01-01T12:00:00.000Z");
  assert.deepEqual(isPlayerAgeEligible(null, minBirthDate), {
    ok: false,
    reason: "BIRTH_DATE_MISSING",
  });
});

test("isPlayerAgeEligible rejects players born before minBirthDate", () => {
  const minBirthDate = new Date("2010-01-01T12:00:00.000Z");
  const birthDate = new Date("2009-12-31T12:00:00.000Z");
  assert.deepEqual(isPlayerAgeEligible(birthDate, minBirthDate), {
    ok: false,
    reason: "TOO_OLD",
  });
});

test("isPlayerAgeEligible allows players born on or after minBirthDate", () => {
  const minBirthDate = new Date("2010-01-01T12:00:00.000Z");
  assert.deepEqual(
    isPlayerAgeEligible(new Date("2010-01-01T12:00:00.000Z"), minBirthDate),
    { ok: true },
  );
  assert.deepEqual(
    isPlayerAgeEligible(new Date("2011-06-15T12:00:00.000Z"), minBirthDate),
    { ok: true },
  );
});

// --- evaluateActiveRequirements ---

test("evaluateActiveRequirements requires at least 2 teams", () => {
  assert.deepEqual(evaluateActiveRequirements([]), {
    ok: false,
    reason: "MIN_TEAMS",
  });
  assert.deepEqual(evaluateActiveRequirements([5]), {
    ok: false,
    reason: "MIN_TEAMS",
  });
});

test("evaluateActiveRequirements requires every team to have at least 1 player", () => {
  assert.deepEqual(evaluateActiveRequirements([5, 0]), {
    ok: false,
    reason: "TEAM_WITHOUT_PLAYERS",
  });
  assert.deepEqual(evaluateActiveRequirements([0, 0, 3]), {
    ok: false,
    reason: "TEAM_WITHOUT_PLAYERS",
  });
});

test("evaluateActiveRequirements passes with 2+ teams all having players", () => {
  assert.deepEqual(evaluateActiveRequirements([1, 1]), { ok: true });
  assert.deepEqual(evaluateActiveRequirements([5, 8, 12]), { ok: true });
});

// --- evaluateEditionDelete ---

test("evaluateEditionDelete allows deleting empty INACTIVE and REGISTRATION editions", () => {
  assert.deepEqual(
    evaluateEditionDelete({ status: "INACTIVE", activeTeams: 0, gameCount: 0 }),
    { allowed: true },
  );
  assert.deepEqual(
    evaluateEditionDelete({
      status: "REGISTRATION",
      activeTeams: 0,
      gameCount: 0,
    }),
    { allowed: true },
  );
});

test("evaluateEditionDelete denies ACTIVE and FINISHED statuses", () => {
  assert.deepEqual(
    evaluateEditionDelete({ status: "ACTIVE", activeTeams: 0, gameCount: 0 }),
    { allowed: false, reason: "STATUS_NOT_DELETABLE" },
  );
  assert.deepEqual(
    evaluateEditionDelete({ status: "FINISHED", activeTeams: 0, gameCount: 0 }),
    { allowed: false, reason: "STATUS_NOT_DELETABLE" },
  );
});

test("evaluateEditionDelete denies editions with active teams or games", () => {
  assert.deepEqual(
    evaluateEditionDelete({
      status: "REGISTRATION",
      activeTeams: 1,
      gameCount: 0,
    }),
    { allowed: false, reason: "HAS_TEAMS" },
  );
  assert.deepEqual(
    evaluateEditionDelete({ status: "INACTIVE", activeTeams: 0, gameCount: 1 }),
    { allowed: false, reason: "HAS_GAMES" },
  );
});

// --- evaluateEditionStatusChange ---

const fixedNow = new Date("2026-06-15T12:00:00.000Z");
const futureDeadline = new Date("2026-06-20T12:00:00.000Z");
const todayDeadline = new Date("2026-06-15T12:00:00.000Z");
const pastDeadline = new Date("2026-06-14T12:00:00.000Z");

test("evaluateEditionStatusChange allows no-op transition to same status", () => {
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "ACTIVE",
      to: "ACTIVE",
      gameCount: 3,
      rosterDeadline: null,
      activeRequirement: { ok: false, reason: "MIN_TEAMS" },
      now: fixedNow,
    }),
    { allowed: true },
  );
});

test("evaluateEditionStatusChange blocks moving to INACTIVE or REGISTRATION when games exist", () => {
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "ACTIVE",
      to: "INACTIVE",
      gameCount: 1,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: false, reason: "HAS_GAMES" },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "ACTIVE",
      to: "REGISTRATION",
      gameCount: 2,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: false, reason: "HAS_GAMES" },
  );
});

test("evaluateEditionStatusChange allows ACTIVE <-> FINISHED even with games", () => {
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "ACTIVE",
      to: "FINISHED",
      gameCount: 4,
      rosterDeadline: pastDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: true },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "FINISHED",
      to: "ACTIVE",
      gameCount: 4,
      rosterDeadline: pastDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: true },
  );
});

test("evaluateEditionStatusChange requires a today-or-future deadline for REGISTRATION", () => {
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "INACTIVE",
      to: "REGISTRATION",
      gameCount: 0,
      rosterDeadline: null,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: false, reason: "DEADLINE_REQUIRED" },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "INACTIVE",
      to: "REGISTRATION",
      gameCount: 0,
      rosterDeadline: pastDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: false, reason: "DEADLINE_REQUIRED" },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "INACTIVE",
      to: "REGISTRATION",
      gameCount: 0,
      rosterDeadline: todayDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: true },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "INACTIVE",
      to: "REGISTRATION",
      gameCount: 0,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: true },
  );
});

test("evaluateEditionStatusChange enforces activeRequirement when moving to ACTIVE", () => {
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "REGISTRATION",
      to: "ACTIVE",
      gameCount: 0,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: false, reason: "MIN_TEAMS" },
      now: fixedNow,
    }),
    { allowed: false, reason: "MIN_TEAMS" },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "REGISTRATION",
      to: "ACTIVE",
      gameCount: 0,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: false, reason: "TEAM_WITHOUT_PLAYERS" },
      now: fixedNow,
    }),
    { allowed: false, reason: "TEAM_WITHOUT_PLAYERS" },
  );
  assert.deepEqual(
    evaluateEditionStatusChange({
      from: "REGISTRATION",
      to: "ACTIVE",
      gameCount: 0,
      rosterDeadline: futureDeadline,
      activeRequirement: { ok: true },
      now: fixedNow,
    }),
    { allowed: true },
  );
});
