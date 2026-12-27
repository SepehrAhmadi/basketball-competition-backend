import test from "node:test";
import assert from "node:assert/strict";
import {
  expandPermissions,
  PERMISSION_CODES,
} from "./legacy.permissions.ts";
import {
  expandOrganizerPermissions,
  getOrganizerDirectRequirements,
  listOrganizerPermissionCatalog,
  ORGANIZER_PERMISSION_CODES,
} from "./organizer.permissions.ts";
import {
  expandPlatformPermissions,
  listPlatformPermissionCatalog,
  PLATFORM_PERMISSION_CODES,
} from "./platform.permissions.ts";

test("ORGANIZER_PERMISSION_CATALOG contains zero global platform permissions", () => {
  const forbiddenPrefixes = [
    "users.",
    "organizations.",
    "teams.",
    "roster.",
    "age-categories.",
    "ops.",
  ];

  for (const code of ORGANIZER_PERMISSION_CODES) {
    for (const prefix of forbiddenPrefixes) {
      assert.equal(
        code.startsWith(prefix),
        false,
        `Organizer permission "${code}" must not use global prefix "${prefix}"`,
      );
    }
  }

  // Organizer cutoffs are separated from global age-categories
  assert.ok(ORGANIZER_PERMISSION_CODES.includes("age-category-cutoffs.view"));
  assert.ok(ORGANIZER_PERMISSION_CODES.includes("age-category-cutoffs.create"));
  assert.ok(ORGANIZER_PERMISSION_CODES.includes("organizer.roles.manage"));
  assert.ok(ORGANIZER_PERMISSION_CODES.includes("organizer.members.manage"));
  assert.ok(ORGANIZER_PERMISSION_CODES.includes("organizer.settings.update"));
});

test("PLATFORM_PERMISSION_CATALOG includes ops and global moderation permissions", () => {
  assert.ok(PLATFORM_PERMISSION_CODES.includes("ops.organizers.verify"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("ops.leagues.review"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("ops.roles.manage"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("ops.admins.manage"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("age-categories.create"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("users.delete"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("organizations.delete"));
  assert.ok(PLATFORM_PERMISSION_CODES.includes("teams.delete"));
});

test("legacy PERMISSION_CATALOG stays intact for backward compatibility", () => {
  assert.ok(PERMISSION_CODES.includes("users.view"));
  assert.ok(PERMISSION_CODES.includes("games.result"));
  const expanded = expandPermissions(["games.result"]);
  assert.ok(expanded.includes("games.view"));
  assert.ok(expanded.includes("groups.view"));
  assert.ok(expanded.includes("leagues.view"));
});

test("expandOrganizerPermissions expands action -> view and cross-resource read dependencies transitively", () => {
  const scorerExpanded = expandOrganizerPermissions(["games.result"]);
  for (const expected of [
    "games.result",
    "games.view",
    "groups.view",
    "competition.view",
    "leagues.view",
    "league-teams.view",
    "league-roster.view",
  ] as const) {
    assert.ok(
      scorerExpanded.includes(expected),
      `Expected games.result to imply ${expected}`,
    );
  }
  // Never implies write permissions
  assert.equal(scorerExpanded.includes("games.update"), false);
  assert.equal(scorerExpanded.includes("games.delete"), false);
  assert.equal(scorerExpanded.includes("league-roster.create"), false);

  const memberManagerExpanded = expandOrganizerPermissions([
    "organizer.members.manage",
  ]);
  assert.ok(memberManagerExpanded.includes("organizer.members.view"));
  assert.ok(memberManagerExpanded.includes("organizer.roles.view"));
  assert.equal(memberManagerExpanded.includes("organizer.roles.manage"), false);

  const cutoffExpanded = expandOrganizerPermissions([
    "age-category-cutoffs.create",
  ]);
  assert.ok(cutoffExpanded.includes("age-category-cutoffs.view"));
  assert.ok(cutoffExpanded.includes("seasons.view"));

  // Unknown or platform-only permissions are stripped safely
  const sanitized = expandOrganizerPermissions([
    "users.delete",
    "ops.organizers.verify",
    "invalid.code",
    "reports.view",
  ]);
  assert.deepEqual(sanitized, ["reports.view"]);
});

test("expandPlatformPermissions expands ops and moderation dependencies", () => {
  const expanded = expandPlatformPermissions(["ops.impersonate", "roster.create"]);
  assert.ok(expanded.includes("ops.impersonate"));
  assert.ok(expanded.includes("ops.organizers.view"));
  assert.ok(expanded.includes("roster.create"));
  assert.ok(expanded.includes("roster.view"));
  assert.ok(expanded.includes("teams.view"));
  assert.equal(expanded.includes("teams.delete"), false);
});

test("serialized permission catalogs include direct requires arrays", () => {
  const organizerCatalog = listOrganizerPermissionCatalog();
  assert.ok(organizerCatalog.length >= 10);
  const membersGroup = organizerCatalog.find((g) => g.title === "همکاران");
  assert.ok(membersGroup);
  const manageEntry = membersGroup.permissions.find(
    (p) => p.code === "organizer.members.manage",
  );
  assert.ok(manageEntry);
  assert.deepEqual(
    [...manageEntry.requires].sort(),
    ["organizer.members.view", "organizer.roles.view"],
  );
  assert.deepEqual(
    getOrganizerDirectRequirements("organizer.settings.update"),
    ["organizer.settings.view"],
  );

  const platformCatalog = listPlatformPermissionCatalog();
  assert.ok(platformCatalog.length >= 8);
});
