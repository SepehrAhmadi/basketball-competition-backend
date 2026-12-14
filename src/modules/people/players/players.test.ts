import "dotenv/config";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import prisma from "../../../config/db.config.ts";
import {
  mapPlayerPositionEntries,
  sortPlayerPositions,
} from "../../../shared/player-positions.ts";
import playerPositionsService from "../../shared/dropdowns/static/player-positions/player-positions.service.ts";
import usersPublicService from "../user/public/users.public.service.ts";
import { queryAdminPlayersReport } from "../../reports/lib/reports.admin.queries.ts";
import playersService from "./players.service.ts";
import { upsertPlayerSchema } from "./players.validation.ts";

describe("player positions (multi-select, optional, dropdown & consumers)", () => {
  const tag = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const createdUserIds: number[] = [];

  after(async () => {
    if (createdUserIds.length > 0) {
      await prisma.player.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.userRole.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it("exposes standard English basketball positions from the static dropdown service", () => {
    const items = playerPositionsService.getAllPositions();
    assert.deepEqual(items, [
      { value: "PG", label: "PG" },
      { value: "SG", label: "SG" },
      { value: "SF", label: "SF" },
      { value: "PF", label: "PF" },
      { value: "C", label: "C" },
    ]);
  });

  it("sorts and deduplicates player positions in canonical order", () => {
    assert.deepEqual(sortPlayerPositions(["C", "PG", "C", "SG"]), [
      "PG",
      "SG",
      "C",
    ]);
    assert.deepEqual(
      mapPlayerPositionEntries([{ position: "PF" }, { position: "PG" }]),
      ["PG", "PF"],
    );
    assert.deepEqual(mapPlayerPositionEntries([]), []);
    assert.deepEqual(mapPlayerPositionEntries(null), []);
  });

  it("validates optional and multi-select positions while rejecting unknown values", () => {
    const emptyPositions = upsertPlayerSchema.parse({
      height: 188,
      positions: [],
    });
    assert.deepEqual(emptyPositions.positions, []);

    const omittedPositions = upsertPlayerSchema.parse({ height: 188 });
    assert.equal(omittedPositions.positions, undefined);

    const multi = upsertPlayerSchema.parse({
      height: 192,
      positions: ["SG", "PG"],
    });
    assert.deepEqual(multi.positions, ["SG", "PG"]);

    assert.throws(() =>
      upsertPlayerSchema.parse({
        height: 190,
        positions: ["INVALID_POS"],
      }),
    );
  });

  it("persists multiple positions, allows clearing to empty, and reflects in public user profile & admin reports", async () => {
    const passwordHash = await bcrypt.hash("TestPass123!", 4);
    const nid = String(Math.floor(1000000000 + Math.random() * 8999999999));
    const user = await prisma.user.create({
      data: {
        fullName: `Player Test ${tag}`,
        email: `player_${tag}@example.com`,
        phone: `0912${tag.slice(-7).padStart(7, "0")}`,
        nationalId: nid,
        passwordHash,
        status: "ACTIVE",
        roles: { create: [{ role: "PLAYER" }] },
      },
    });
    createdUserIds.push(user.id);

    const initial = await playersService.getOwnProfile(user.id);
    assert.equal(initial, null);

    // Save with multiple out-of-order + duplicate positions
    const created = await playersService.upsertOwnProfile(user.id, {
      height: 193.5,
      positions: ["PF", "PG", "PF"],
    });
    assert.equal(created.height, 193.5);
    assert.deepEqual(created.positions, ["PG", "PF"]);

    // Verify public profile returns the positions array
    const publicProfile = await usersPublicService.getPublicUser(user.id);
    assert.ok(publicProfile.player);
    assert.deepEqual(publicProfile.player.positions, ["PG", "PF"]);
    assert.equal(publicProfile.player.height, 193.5);

    // Partial update without positions preserves existing positions
    const updatedHeight = await playersService.upsertOwnProfile(user.id, {
      height: 195,
    });
    assert.equal(updatedHeight.height, 195);
    assert.deepEqual(updatedHeight.positions, ["PG", "PF"]);

    // Clearing positions to empty array works (optional)
    const cleared = await playersService.upsertOwnProfile(user.id, {
      height: 195,
      positions: [],
    });
    assert.deepEqual(cleared.positions, []);

    const fetched = await playersService.getOwnProfile(user.id);
    assert.ok(fetched);
    assert.deepEqual(fetched.positions, []);

    // Verify admin players report query executes cleanly with new schema
    const report = await queryAdminPlayersReport({
      scope: {},
      minGames: 1,
      mode: "perGame",
      sortBy: "eff",
      sortDir: "desc",
      page: 1,
      pageSize: 5,
    });
    assert.ok(Array.isArray(report.items));
    for (const row of report.items) {
      assert.ok(Array.isArray(row.positions));
    }
  });
});
