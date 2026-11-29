import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLeagueEditionLabel,
  buildLeagueSeriesLabel,
  resolveLeagueStatuses,
} from "./league-dropdown.rules.ts";

describe("resolveLeagueStatuses", () => {
  it("no filter returns every status", () => {
    assert.deepEqual([...resolveLeagueStatuses()], [
      "INACTIVE",
      "REGISTRATION",
      "ACTIVE",
      "FINISHED",
    ]);
  });

  it("requested status narrows to one", () => {
    assert.deepEqual([...resolveLeagueStatuses("INACTIVE")], ["INACTIVE"]);
    assert.deepEqual([...resolveLeagueStatuses("FINISHED")], ["FINISHED"]);
  });
});

describe("buildLeagueEditionLabel", () => {
  it("joins series, season and age category with an em dash", () => {
    assert.equal(
      buildLeagueEditionLabel({
        seriesName: "لیگ برتر نوجوانان",
        seasonName: "فصل ۱۴۰۵",
        ageCategoryName: "نوجوانان",
      }),
      "لیگ برتر نوجوانان — فصل ۱۴۰۵ — نوجوانان",
    );
  });
});

describe("buildLeagueSeriesLabel", () => {
  it("joins series name and age category with an em dash", () => {
    assert.equal(
      buildLeagueSeriesLabel({
        name: "لیگ برتر نوجوانان",
        ageCategoryName: "نوجوانان",
      }),
      "لیگ برتر نوجوانان — نوجوانان",
    );
  });
});
