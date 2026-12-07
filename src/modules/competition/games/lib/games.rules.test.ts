import test from "node:test";
import assert from "node:assert/strict";
import { evaluateGameActions, getGamesLockReason } from "./games.rules.ts";

test("getGamesLockReason allows KNOCKOUT_ONLY and blocks unset/inactive/finished", () => {
  assert.equal(
    getGamesLockReason({ status: "ACTIVE", format: "KNOCKOUT_ONLY" }),
    null,
  );
  assert.equal(
    getGamesLockReason({ status: "ACTIVE", format: "GROUPS_KNOCKOUT" }),
    null,
  );
  assert.equal(
    getGamesLockReason({ status: "ACTIVE", format: null }),
    "FORMAT_NOT_SET",
  );
  assert.equal(
    getGamesLockReason({ status: "REGISTRATION", format: "KNOCKOUT_ONLY" }),
    "LEAGUE_NOT_ACTIVE",
  );
  assert.equal(
    getGamesLockReason({ status: "FINISHED", format: "KNOCKOUT_ONLY" }),
    "FINISHED",
  );
});

test("evaluateGameActions enforces BRACKET_EXISTS and DEPENDENT_STARTED", () => {
  const groupWithBracket = evaluateGameActions({
    status: "FINISHED",
    leagueStatus: "ACTIVE",
    hasReplacement: false,
    bracketExists: true,
  });
  assert.equal(groupWithBracket.result, "BRACKET_EXISTS");
  assert.equal(groupWithBracket.delete, "STATUS_LOCKED");

  const bracketWithNextStarted = evaluateGameActions({
    status: "FINISHED",
    leagueStatus: "ACTIVE",
    hasReplacement: false,
    dependentStarted: true,
  });
  assert.equal(bracketWithNextStarted.result, "DEPENDENT_STARTED");

  const canceledWithNextStarted = evaluateGameActions({
    status: "CANCELED",
    leagueStatus: "ACTIVE",
    hasReplacement: false,
    dependentStarted: true,
  });
  assert.equal(canceledWithNextStarted.delete, "DEPENDENT_STARTED");
  assert.equal(canceledWithNextStarted.result, "STATUS_LOCKED");

  const editableBracketGame = evaluateGameActions({
    status: "FINISHED",
    leagueStatus: "ACTIVE",
    hasReplacement: false,
    dependentStarted: false,
  });
  assert.equal(editableBracketGame.result, null);
});
