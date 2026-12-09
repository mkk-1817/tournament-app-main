import { describe, expect, it } from "vitest";
import { initials, isPlayable, setSummary, statusRule } from "../ui";
import type { Match } from "../types";

const baseMatch: Match = {
  id: "m1",
  tournament_id: "t1",
  stage: "main",
  round: 1,
  round_name: "Final",
  slot: 1,
  home: { participant_id: "p1", name: "Alpha" },
  away: { participant_id: "p2", name: "Beta" },
  status: "scheduled",
  sets: [],
  is_draw: false,
  detail: {},
};

describe("ui helpers", () => {
  it("computes initials cleanly", () => {
    expect(initials("Maya Iyer")).toBe("MI");
    expect(initials("Bracketeer")).toBe("B");
  });

  it("checks match playability accurately", () => {
    expect(isPlayable(baseMatch)).toBe(true);
    expect(isPlayable({ ...baseMatch, status: "pending" })).toBe(false);
    expect(isPlayable({ ...baseMatch, away: { participant_id: null, name: null } })).toBe(false);
  });

  it("formats set summaries", () => {
    expect(setSummary({ ...baseMatch, sets: [{ home: 21, away: 18 }, { home: 21, away: 15 }] })).toBe(
      "21-18  21-15",
    );
  });

  it("maps statusRule colors", () => {
    expect(statusRule("live")).toBe("var(--live)");
    expect(statusRule("completed")).toBe("var(--ink)");
  });
});
