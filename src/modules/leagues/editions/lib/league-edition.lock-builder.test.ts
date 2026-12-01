import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEditionLocks,
  type EditionLockFacts,
} from "./league-edition.lock-builder.ts";

const future = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
const noFacts = (): EditionLockFacts => ({
  activeTeams: 0,
  gameCount: 0,
  playerCountsPerTeam: [],
});

const codeOf = (lock: { code: string } | null) => lock?.code ?? null;
const optionCode = (
  locks: ReturnType<typeof buildEditionLocks>,
  status: string,
) => codeOf(locks.statusOptions.find((option) => option.status === status)!.lock);

describe("buildEditionLocks", () => {
  it("empty INACTIVE edition is deletable; registration needs a deadline", () => {
    const locks = buildEditionLocks({
      status: "INACTIVE",
      rosterDeadline: null,
      isSuperAdmin: false,
      facts: noFacts(),
    });
    assert.equal(locks.deleteLock, null);
    assert.equal(locks.editLock, null);
    assert.equal(locks.statusLock, null);
    assert.equal(optionCode(locks, "INACTIVE"), null);
    assert.equal(optionCode(locks, "REGISTRATION"), "DEADLINE_REQUIRED");
    assert.equal(optionCode(locks, "ACTIVE"), "MIN_TEAMS");
    assert.equal(optionCode(locks, "FINISHED"), null);
  });

  it("registration with one team blocks delete and ACTIVE", () => {
    const locks = buildEditionLocks({
      status: "REGISTRATION",
      rosterDeadline: future(),
      isSuperAdmin: false,
      facts: { activeTeams: 1, gameCount: 0, playerCountsPerTeam: [3] },
    });
    assert.equal(codeOf(locks.deleteLock), "HAS_TEAMS");
    assert.equal(optionCode(locks, "REGISTRATION"), null);
    assert.equal(optionCode(locks, "ACTIVE"), "MIN_TEAMS");
  });

  it("a team without players blocks ACTIVE", () => {
    const locks = buildEditionLocks({
      status: "REGISTRATION",
      rosterDeadline: future(),
      isSuperAdmin: false,
      facts: { activeTeams: 2, gameCount: 0, playerCountsPerTeam: [3, 0] },
    });
    assert.equal(optionCode(locks, "ACTIVE"), "TEAM_WITHOUT_PLAYERS");
    assert.equal(optionCode(locks, "INACTIVE"), null);
  });

  it("ACTIVE edition with games cannot be deleted or moved back", () => {
    const locks = buildEditionLocks({
      status: "ACTIVE",
      rosterDeadline: null,
      isSuperAdmin: false,
      facts: { activeTeams: 2, gameCount: 4, playerCountsPerTeam: [5, 5] },
    });
    assert.equal(codeOf(locks.deleteLock), "STATUS_NOT_DELETABLE");
    assert.equal(optionCode(locks, "INACTIVE"), "HAS_GAMES");
    assert.equal(optionCode(locks, "REGISTRATION"), "HAS_GAMES");
    assert.equal(optionCode(locks, "ACTIVE"), null);
    assert.equal(optionCode(locks, "FINISHED"), null);
  });

  it("FINISHED edition for a plain admin is fully locked", () => {
    const locks = buildEditionLocks({
      status: "FINISHED",
      rosterDeadline: null,
      isSuperAdmin: false,
      facts: { activeTeams: 2, gameCount: 4, playerCountsPerTeam: [5, 5] },
    });
    assert.equal(codeOf(locks.editLock), "FINISHED_LOCKED");
    assert.equal(codeOf(locks.statusLock), "FINISHED_LOCKED");
    assert.equal(optionCode(locks, "ACTIVE"), "FINISHED_LOCKED");
    assert.equal(optionCode(locks, "FINISHED"), null);
  });

  it("FINISHED edition for a SUPER_ADMIN can reopen, with game rules applied", () => {
    const locks = buildEditionLocks({
      status: "FINISHED",
      rosterDeadline: null,
      isSuperAdmin: true,
      facts: { activeTeams: 2, gameCount: 4, playerCountsPerTeam: [5, 5] },
    });
    assert.equal(codeOf(locks.editLock), "FINISHED_LOCKED");
    assert.equal(locks.statusLock, null);
    assert.equal(optionCode(locks, "INACTIVE"), "HAS_GAMES");
    assert.equal(optionCode(locks, "ACTIVE"), null);
  });
});
