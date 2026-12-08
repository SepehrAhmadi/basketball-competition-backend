import test from "node:test";
import assert from "node:assert/strict";
import type { Actor, Membership } from "../../authz/actor.ts";
import { isSeasonEditable } from "../seasons/lib/season.rules.ts";
import { canViewSeasonRoster, rosterPolicy } from "./teams.policy.ts";

function makeActor(overrides: Partial<Actor> & { memberships?: Record<string, Membership> } = {}): Actor {
  const { memberships = {}, ...rest } = overrides;
  return {
    userId: 100,
    isAdmin: false,
    managedOrgIds: new Set<number>(),
    memberOrgIds: new Set<number>(),
    memberTeamIds: new Set<number>(),
    membershipFor: (teamId: number, seasonId: number) => memberships[`${teamId}:${seasonId}`],
    ...rest,
  };
}

test("isSeasonEditable checks isActive and Tehran endDate", () => {
  const now = new Date("2026-06-15T12:00:00Z"); // 2026-06-15 in Asia/Tehran

  assert.equal(
    isSeasonEditable({ isActive: true, endDate: new Date("2026-06-20T12:00:00Z") }, now),
    true,
  );
  assert.equal(
    isSeasonEditable({ isActive: true, endDate: new Date("2026-06-15T12:00:00Z") }, now),
    true,
  );
  assert.equal(
    isSeasonEditable({ isActive: true, endDate: new Date("2026-06-14T12:00:00Z") }, now),
    false,
  );
  assert.equal(
    isSeasonEditable({ isActive: false, endDate: new Date("2026-06-20T12:00:00Z") }, now),
    false,
  );
});

test("canViewSeasonRoster restricts non-managers to seasons they participated in", () => {
  const admin = makeActor({ isAdmin: true });
  const orgManager = makeActor({ managedOrgIds: new Set([1]) });
  const pastMember = makeActor({
    memberOrgIds: new Set([1]),
    memberTeamIds: new Set([10]),
    memberships: {
      "10:1": { role: "PLAYER", isHeadCoach: false },
    },
  });

  assert.equal(canViewSeasonRoster(admin, { organizationId: 1, teamId: 10, seasonId: 2 }), true);
  assert.equal(canViewSeasonRoster(orgManager, { organizationId: 1, teamId: 10, seasonId: 2 }), true);
  assert.equal(canViewSeasonRoster(pastMember, { organizationId: 1, teamId: 10, seasonId: 1 }), true);
  assert.equal(canViewSeasonRoster(pastMember, { organizationId: 1, teamId: 10, seasonId: 2 }), false);
});

test("rosterPolicy locks non-admins when seasonEditable is false", () => {
  const admin = makeActor({ isAdmin: true });
  const orgManager = makeActor({ managedOrgIds: new Set([1]) });
  const headCoach = makeActor({
    memberships: { "10:1": { role: "COACH", isHeadCoach: true } },
  });
  const assistantCoach = makeActor({
    memberships: { "10:1": { role: "COACH", isHeadCoach: false } },
  });
  const player = makeActor({
    memberships: { "10:1": { role: "PLAYER", isHeadCoach: false } },
  });

  const locked = { assignHeadCoach: false, manageCoaches: false, managePlayers: false };

  // Ended / non-editable season
  assert.deepEqual(
    rosterPolicy(admin, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: false }),
    { assignHeadCoach: true, manageCoaches: true, managePlayers: true },
  );
  assert.deepEqual(
    rosterPolicy(orgManager, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: false }),
    locked,
  );
  assert.deepEqual(
    rosterPolicy(headCoach, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: false }),
    locked,
  );
  assert.deepEqual(
    rosterPolicy(assistantCoach, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: false }),
    locked,
  );
  assert.deepEqual(
    rosterPolicy(player, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: false }),
    locked,
  );

  // Editable season preserves normal permissions
  assert.deepEqual(
    rosterPolicy(orgManager, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: true }),
    { assignHeadCoach: true, manageCoaches: true, managePlayers: true },
  );
  assert.deepEqual(
    rosterPolicy(headCoach, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: true }),
    { assignHeadCoach: false, manageCoaches: true, managePlayers: true },
  );
  assert.deepEqual(
    rosterPolicy(assistantCoach, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: true }),
    { assignHeadCoach: false, manageCoaches: false, managePlayers: true },
  );
  assert.deepEqual(
    rosterPolicy(player, { organizationId: 1, teamId: 10, seasonId: 1, seasonEditable: true }),
    locked,
  );
});
