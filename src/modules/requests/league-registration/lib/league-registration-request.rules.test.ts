import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLeagueRegistrationPendingKey,
  countEligiblePlayersForCutoff,
  evaluateAdminCancelInvite,
  evaluateApproveRequest,
  evaluateRegistrationIssues,
  evaluateRejectRequest,
} from "./league-registration-request.rules.ts";
import { buildRegistrationIssues } from "./league-registration-request.advisories.ts";

test("buildLeagueRegistrationPendingKey creates deterministic unique key", () => {
  assert.equal(
    buildLeagueRegistrationPendingKey(12, 45),
    "EDITION_REG:12:45",
  );
});

test("evaluateApproveRequest checks pending, status, window, team/org, duplicate, roster, and capacity", () => {
  const validFacts = {
    requestStatus: "PENDING" as const,
    editionStatus: "REGISTRATION" as const,
    rosterDeadline: new Date("2026-12-30T12:00:00.000Z"),
    now: new Date("2026-12-27T12:00:00.000Z"),
    activeTeamsCount: 7,
    maxTeams: 8,
    teamStatus: "ACTIVE" as const,
    organizationStatus: "ACTIVE" as const,
    seasonRosterCount: 10,
    alreadyActiveInEdition: false,
  };

  assert.equal(evaluateApproveRequest(validFacts), null);
  assert.equal(
    evaluateApproveRequest({ ...validFacts, requestStatus: "REJECTED" }),
    "NOT_PENDING",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, editionStatus: "ACTIVE" }),
    "EDITION_STATUS_CLOSED",
  );
  assert.equal(
    evaluateApproveRequest({
      ...validFacts,
      rosterDeadline: new Date("2026-12-26T12:00:00.000Z"),
    }),
    "WINDOW_CLOSED",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, rosterDeadline: null }),
    null,
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, teamStatus: "INACTIVE" }),
    "TEAM_NOT_ACTIVE",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, organizationStatus: "DELETED" }),
    "ORG_NOT_ACTIVE",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, alreadyActiveInEdition: true }),
    "ALREADY_REGISTERED",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, seasonRosterCount: 0 }),
    "NO_SEASON_ROSTER",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, activeTeamsCount: 8, maxTeams: 8 }),
    "CAPACITY_FULL",
  );
  assert.equal(
    evaluateApproveRequest({ ...validFacts, activeTeamsCount: 50, maxTeams: null }),
    null,
  );
});

test("evaluateRejectRequest allows only PENDING requests", () => {
  assert.equal(evaluateRejectRequest("PENDING"), null);
  assert.equal(evaluateRejectRequest("APPROVED"), "NOT_PENDING");
  assert.equal(evaluateRejectRequest("CANCELED"), "NOT_PENDING");
});

test("evaluateAdminCancelInvite allows only PENDING ORGANIZER_INVITE", () => {
  assert.equal(evaluateAdminCancelInvite("PENDING", "ORGANIZER_INVITE"), null);
  assert.equal(
    evaluateAdminCancelInvite("PENDING", "CLUB_REQUEST"),
    "WRONG_DIRECTION",
  );
  assert.equal(
    evaluateAdminCancelInvite("APPROVED", "ORGANIZER_INVITE"),
    "NOT_PENDING",
  );
  assert.equal(
    evaluateAdminCancelInvite("REJECTED", "ORGANIZER_INVITE"),
    "NOT_PENDING",
  );
});

test("evaluateRegistrationIssues flags AGE_CATEGORY_MISMATCH and NO_ELIGIBLE_PLAYERS", () => {
  const issues = evaluateRegistrationIssues({
    teamAgeCategoryId: 2,
    teamAgeCategoryName: "جوانان",
    editionAgeCategoryId: 1,
    editionAgeCategoryName: "نوجوانان",
    eligiblePlayersCount: 0,
  });
  assert.deepEqual(
    issues.map((i) => i.code),
    ["AGE_CATEGORY_MISMATCH", "NO_ELIGIBLE_PLAYERS"],
  );

  // Team without ageCategoryId does not trigger AGE_CATEGORY_MISMATCH
  const nullCategoryIssues = evaluateRegistrationIssues({
    teamAgeCategoryId: null,
    teamAgeCategoryName: null,
    editionAgeCategoryId: 1,
    editionAgeCategoryName: "نوجوانان",
    eligiblePlayersCount: 5,
  });
  assert.deepEqual(nullCategoryIssues, []);
});

test("countEligiblePlayersForCutoff counts players meeting minBirthDate", () => {
  const minBirthDate = new Date("2010-01-01T12:00:00.000Z");
  const birthDates = [
    new Date("2011-05-01T12:00:00.000Z"),
    new Date("2010-01-01T12:00:00.000Z"),
    new Date("2009-12-31T12:00:00.000Z"),
    null,
  ];
  assert.equal(countEligiblePlayersForCutoff(birthDates, minBirthDate), 2);
  assert.equal(countEligiblePlayersForCutoff(birthDates, null), birthDates.length);
});

test("buildRegistrationIssues formats teamCategory and editionCategory placeholders", () => {
  const descriptors = evaluateRegistrationIssues({
    teamAgeCategoryId: 1,
    teamAgeCategoryName: "نوجوانان",
    editionAgeCategoryId: 10,
    editionAgeCategoryName: "بزرگسالان",
    eligiblePlayersCount: 0,
  });
  const advisories = buildRegistrationIssues(descriptors);
  assert.equal(advisories.length, 2);
  assert.equal(advisories[0]?.code, "AGE_CATEGORY_MISMATCH");
  assert.equal(advisories[0]?.message.includes("{"), false);
  assert.equal(advisories[0]?.message.includes("نوجوانان"), true);
  assert.equal(advisories[0]?.message.includes("بزرگسالان"), true);
});
