import "dotenv/config";
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../../config/db.config.ts";
import reportsService from "./reports.service.ts";
import {
  publicPlayerLeadersQuerySchema,
  publicTeamLeadersQuerySchema,
} from "./reports.validation.ts";

describe("public reports search", () => {
  after(async () => {
    await prisma.$disconnect();
  });

  it("validates and normalizes optional search query params", () => {
    const playerParsed = publicPlayerLeadersQuerySchema.parse({
      search: "  علي  ",
      metric: "ppg",
    });
    assert.equal(playerParsed.search, "علی");
    assert.equal(playerParsed.metric, "ppg");

    const blankTeamParsed = publicTeamLeadersQuerySchema.parse({
      search: "   ",
    });
    assert.equal(blankTeamParsed.search, undefined);
  });

  it("filters player leaders by search term safely", async () => {
    const baseline = await reportsService.getPlayerLeaders(
      publicPlayerLeadersQuerySchema.parse({ page: 1, pageSize: 5 }),
    );

    const noMatch = await reportsService.getPlayerLeaders(
      publicPlayerLeadersQuerySchema.parse({
        search: "__nonexistent_player_xyz_999__",
        page: 1,
        pageSize: 5,
      }),
    );
    assert.equal(noMatch.items.length, 0);
    assert.equal(noMatch.total, 0);

    if (baseline.items.length > 0) {
      const target = baseline.items[0]!;
      const term = target.fullName.slice(0, Math.min(4, target.fullName.length));
      const matched = await reportsService.getPlayerLeaders(
        publicPlayerLeadersQuerySchema.parse({
          search: term,
          page: 1,
          pageSize: 20,
        }),
      );
      assert.ok(matched.total >= 1);
      assert.ok(matched.items.some((item) => item.userId === target.userId));
    }
  });

  it("filters team leaders by team or organization search term safely", async () => {
    const baseline = await reportsService.getTeamLeaders(
      publicTeamLeadersQuerySchema.parse({ page: 1, pageSize: 5 }),
    );

    const noMatch = await reportsService.getTeamLeaders(
      publicTeamLeadersQuerySchema.parse({
        search: "__nonexistent_team_xyz_999__",
        page: 1,
        pageSize: 5,
      }),
    );
    assert.equal(noMatch.items.length, 0);
    assert.equal(noMatch.total, 0);

    if (baseline.items.length > 0) {
      const target = baseline.items[0]!;
      const term = target.name.slice(0, Math.min(4, target.name.length));
      const matched = await reportsService.getTeamLeaders(
        publicTeamLeadersQuerySchema.parse({
          search: term,
          page: 1,
          pageSize: 20,
        }),
      );
      assert.ok(matched.total >= 1);
      assert.ok(matched.items.some((item) => item.teamId === target.teamId));
    }
  });
});
