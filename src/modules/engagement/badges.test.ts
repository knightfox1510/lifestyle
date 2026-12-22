import { describe, expect, it } from "vitest";
import { badges, longestRun, nextBadge, type BadgeStats } from "./badges";

const base: BadgeStats = { closedDays: 3, bestStreak: 9, doses: 12, meals: null, proteinDays: 31, weighIns: 20, campsReached: 1, summit: false, sets: 140, records: 4, balancedWeeks: 0, journalEntries: null, goalsDone: 0, focusSessions: null, jarsFilled: 0, cheersSent: 2, inStepDays: null, milestones: new Set(["water_week"]) };

describe("badges", () => {
  it("earns what you've done, shows progress on the rest, and leaves off modules you don't use", () => {
    const list = badges(base);
    const by = Object.fromEntries(list.map((b) => [b.key, b]));
    expect(by.first_close.earned).toBe(true);
    expect(by.streak_7.earned).toBe(true);
    expect(by.streak_30).toMatchObject({ earned: false, value: 9, target: 30 });
    expect(by.protein_30.earned).toBe(true);
    expect(by.sets_100.earned).toBe(true);
    expect(by.water_week.earned).toBe(true);
    expect(by.summit.earned).toBe(false);
    expect(by.meals_100).toBeUndefined();
    expect(by.journal_30).toBeUndefined();
    expect(by.leak_free_week).toBeUndefined();
    expect(by.prs_25.value).toBe(4);
  });

  it("finds the longest run of days", () => {
    expect(longestRun(["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-02"])).toBe(3);
    expect(longestRun([])).toBe(0);
    expect(longestRun(["2026-12-31", "2027-01-01"])).toBe(2);
  });

  it("points at the badge you're closest to", () => {
    expect(nextBadge(badges(base))?.key).toBe("doses_30");
  });
});
