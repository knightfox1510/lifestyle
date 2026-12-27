import { describe, expect, it } from "vitest";
import { weekCheckin, type CheckinInput } from "./checkin";

const today = "2027-01-17";
const day = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
const base: CheckinInput = {
  goal: "lose", paceKg: 0.5, startKg: 82, weekNo: 3,
  targets: { kcal: 2050, protein: 130, steps: 8000, floor: 1750, maintenance: 2600 },
  plannedSessions: 4,
  weights: [{ date: day(12), kg: 81.2 }, { date: day(9), kg: 81 }, { date: day(5), kg: 80.6 }, { date: day(2), kg: 80.4 }],
  food: [1, 2, 3, 4, 5, 6].map((n) => ({ date: day(n), kcal: 2000, protein: 125 })),
  steps: [8200, 8400, 7900, 8100, 8300, 8000, 8600],
  sessionsDone: 4, differentDays: 0, today,
};

describe("weekly check-in", () => {
  it("on track: a week's average against the week before, no change", () => {
    const c = weekCheckin(base);
    expect(c.weekChangeKg).toBe(-0.6);
    expect([c.status, c.change]).toEqual(["on_track", null]);
    expect(c.headline).toBe("−0.6 kg this week. Right on pace.");
  });
  it("a little slow: says so, changes nothing", () => {
    const c = weekCheckin({ ...base, weights: [{ date: day(10), kg: 81 }, { date: day(8), kg: 81 }, { date: day(3), kg: 80.8 }, { date: day(1), kg: 80.8 }] });
    expect(c.headline).toMatch(/a little slower than planned/);
    expect(c.change).toBeNull();
  });
  it("needs at least 2 weigh-ins this week", () => {
    const c = weekCheckin({ ...base, weights: [{ date: day(9), kg: 81 }, { date: day(2), kg: 80.4 }] });
    expect([c.status, c.change]).toEqual(["not_enough_data", null]);
  });
  it("too fast: eat 150 more", () => {
    const c = weekCheckin({ ...base, weights: [{ date: day(10), kg: 81.5 }, { date: day(8), kg: 81.5 }, { date: day(3), kg: 80.2 }, { date: day(1), kg: 80 }] });
    expect(c.status).toBe("too_fast");
    expect(c.change).toEqual({ kcal: 2200 });
  });
  it("too slow while following the plan: more steps first, then 100 kcal less, never below the floor", () => {
    const slow = { ...base, weights: [{ date: day(10), kg: 81 }, { date: day(8), kg: 81 }, { date: day(3), kg: 81 }, { date: day(1), kg: 80.9 }] };
    expect(weekCheckin(slow).change).toEqual({ steps: 9000 });
    expect(weekCheckin({ ...slow, steps: [5000, 5200] }).change).toEqual({ kcal: 1950 });
    expect(weekCheckin({ ...slow, steps: [5000], targets: { ...base.targets, kcal: 1750 } }).change).toBeNull();
  });
  it("too slow but not following the plan: no change, say why", () => {
    const c = weekCheckin({ ...base, weights: [{ date: day(10), kg: 81 }, { date: day(8), kg: 81 }, { date: day(3), kg: 81 }, { date: day(1), kg: 81 }], food: [1, 2, 3, 4, 5].map((n) => ({ date: day(n), kcal: 2400, protein: 90 })) });
    expect([c.status, c.change]).toEqual(["too_slow", null]);
    expect(c.notes.join(" ")).toMatch(/over the plan/);
    expect(c.notes.join(" ")).toMatch(/Protein was short on 5 days/);
  });
  it("a rise is treated as water, and different days explain a slow week", () => {
    const up = { ...base, weights: [{ date: day(10), kg: 80.5 }, { date: day(8), kg: 80.5 }, { date: day(3), kg: 81 }, { date: day(1), kg: 81 }] };
    expect([weekCheckin(up).status, weekCheckin(up).change]).toEqual(["gaining", null]);
    expect(weekCheckin({ ...up, differentDays: 3 }).change).toBeNull();
  });
  it("muscle gain: a bit more food when nothing moves", () => {
    const c = weekCheckin({ ...base, goal: "gain", paceKg: 0.25, weights: [{ date: day(10), kg: 70 }, { date: day(8), kg: 70 }, { date: day(3), kg: 70 }, { date: day(1), kg: 70 }], targets: { ...base.targets, kcal: 2700 }, food: [1, 2, 3, 4, 5].map((n) => ({ date: day(n), kcal: 2650, protein: 130 })) });
    expect(c.change).toEqual({ kcal: 2850 });
  });
});
