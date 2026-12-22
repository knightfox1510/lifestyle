import { describe, expect, it } from "vitest";
import { butterflies, plant, weekIndex, weeklyChallenge } from "./together";
import { addDays } from "@/lib/dates";

const T = "2026-12-22";
const days = (...offsets: number[]) => new Set(offsets.map((o) => addDays(T, -o)));

describe("the weekly challenge", () => {
  const people = [
    { name: "A", closedDays: 3, workouts: 2, steps: 40000 },
    { name: "B", closedDays: 2, workouts: null, steps: 52000 },
  ];
  it("only picks what both share, the same all week, turning week by week", () => {
    const c = weeklyChallenge(people, "2026-12-21")!;
    expect(["closed", "steps"]).toContain(c.kind);
    expect(weeklyChallenge(people, "2026-12-21")).toEqual(c);
    const next = weeklyChallenge(people, "2026-12-28")!;
    expect(next.kind).not.toBe(c.kind);
  });
  it("adds both parts toward one target", () => {
    const c = weeklyChallenge([{ name: "A", closedDays: 5, workouts: null, steps: null }, { name: "B", closedDays: 4, workouts: null, steps: null }], "2026-12-21")!;
    expect(c).toMatchObject({ kind: "closed", total: 9, target: 8, done: true });
  });
  it("needs two people and something both share", () => {
    expect(weeklyChallenge([people[0]], "2026-12-21")).toBeNull();
    expect(weeklyChallenge([{ name: "A", closedDays: null, workouts: 1, steps: null }, { name: "B", closedDays: 1, workouts: null, steps: null }], "2026-12-21")).toBeNull();
  });
  it("counts weeks from a Monday", () => {
    expect(weekIndex("2026-01-05")).toBe(0);
    expect(weekIndex("2026-01-11")).toBe(0);
    expect(weekIndex("2026-01-12")).toBe(1);
  });
});

describe("the garden", () => {
  it("grows with the year's logged days, blooms for the last fortnight and droops after quiet days", () => {
    const p = plant("A", days(0, 1, 2, 5, 13, 20), T);
    expect(p).toMatchObject({ stage: "sprout", daysThisYear: 6, wilting: false });
    expect(p.blooms.at(-1)).toBe(true);
    expect(p.blooms[0]).toBe(true); // 13 days ago
    expect(p.blooms.filter(Boolean)).toHaveLength(5);
    expect(plant("A", days(3, 4, 5), T).wilting).toBe(true);
    expect(plant("A", new Set(), T)).toMatchObject({ stage: "seed", wilting: false });
    expect(plant("A", new Set(Array.from({ length: 70 }, (_, i) => addDays(T, -i))), T).stage).toBe("tree");
  });
  it("sends a butterfly for each day you both logged this week", () => {
    expect(butterflies(days(0, 1, 2, 9), days(1, 2, 3, 9), T)).toBe(2);
  });
});
