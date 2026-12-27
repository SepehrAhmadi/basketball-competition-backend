import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ORGANIZER_ROLES } from "./organizer-default-roles.ts";
import { hasPrivilegeEscalation } from "./organizer-rbac.rules.ts";
import {
  expandOrganizerPermissions,
  ORGANIZER_PERMISSION_CODES,
} from "../../../shared/permissions/organizer.permissions.ts";

test("DEFAULT_ORGANIZER_ROLES defines 4 valid starter roles with unique names and scoped permissions", () => {
  assert.equal(DEFAULT_ORGANIZER_ROLES.length, 4);

  const names = new Set(DEFAULT_ORGANIZER_ROLES.map((r) => r.name));
  assert.equal(names.size, 4);

  const validCodeSet = new Set<string>(ORGANIZER_PERMISSION_CODES);
  for (const preset of DEFAULT_ORGANIZER_ROLES) {
    assert.ok(preset.permissions.length > 0);
    for (const perm of preset.permissions) {
      assert.ok(
        validCodeSet.has(perm),
        `Default role "${preset.name}" contains unknown code "${perm}"`,
      );
    }
  }

  // League manager default role must not include settings, billing, or staff management
  const leagueManager = DEFAULT_ORGANIZER_ROLES.find(
    (r) => r.name === "مدیر لیگ",
  );
  assert.ok(leagueManager);
  const leagueManagerExpanded = expandOrganizerPermissions(
    leagueManager.permissions,
  );
  assert.equal(leagueManagerExpanded.includes("organizer.settings.update"), false);
  assert.equal(leagueManagerExpanded.includes("organizer.members.manage"), false);
  assert.equal(leagueManagerExpanded.includes("billing.manage"), false);

  // Live scorer expands to games.view + league-roster.view
  const scorer = DEFAULT_ORGANIZER_ROLES.find((r) => r.name === "آمارگیر زنده");
  assert.ok(scorer);
  const scorerExpanded = expandOrganizerPermissions(scorer.permissions);
  assert.ok(scorerExpanded.includes("games.result"));
  assert.ok(scorerExpanded.includes("games.view"));
  assert.ok(scorerExpanded.includes("league-roster.view"));
});

test("hasPrivilegeEscalation allows owners and blocks non-owners granting unheld permissions", () => {
  assert.equal(
    hasPrivilegeEscalation(
      { isOwner: true, permissions: [] },
      ["billing.manage", "organizer.settings.update"],
    ),
    false,
  );

  const actor = {
    isOwner: false,
    permissions: expandOrganizerPermissions([
      "organizer.roles.manage",
      "organizer.members.manage",
      "games.result",
    ]),
  };

  // Allowed: subset of actor's own permissions (including implied reads)
  assert.equal(hasPrivilegeEscalation(actor, ["games.result"]), false);
  assert.equal(hasPrivilegeEscalation(actor, ["league-roster.view"]), false);

  // Denied: permission the actor does not hold
  assert.equal(hasPrivilegeEscalation(actor, ["billing.manage"]), true);
  assert.equal(hasPrivilegeEscalation(actor, ["seasons.create"]), true);
  assert.equal(
    hasPrivilegeEscalation(actor, ["games.result", "organizer.settings.update"]),
    true,
  );
});
