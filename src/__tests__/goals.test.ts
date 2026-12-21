import { describe, expect, it } from "vitest";
import { dueLabel, goalProgress, nextMilestones, overallProgress, pace, roadmapBar, trailPoint, yearFraction } from "@/modules/goals/logic";
import type { Goal, GoalMilestone } from "@/lib/types";

const goal = (o: Partial<Goal> = {}): Goal => ({
  id: "g1", owner_id: "u1", household_id: "h1", scope: "personal", area: "work", title: "Lead the Q1 launch", why: null,
  start_date: "2027-01-01", due_date: "2027-03-31", status: "active", completed_at: null, created_at: "2026-12-21T00:00:00Z", ...o,
});
const ms = (id: string, position: number, done = false, due: string | null = null, goal_id = "g1"): GoalMilestone => ({
  id, goal_id, title: id, due_date: due, done_at: done ? "2027-01-05T00:00:00Z" : null, position, created_at: "2026-12-21T00:00:00Z",
});

describe("goal progress", () => {
  it("is the share of steps ticked", () => {
    expect(goalProgress(goal(), [ms("a", 0, true), ms("b", 1), ms("c", 2), ms("d", 3)])).toEqual({ done: 1, total: 4, pct: 25 });
    expect(goalProgress(goal(), [])).toEqual({ done: 0, total: 0, pct: 0 });
  });
  it("is full once the goal is marked done", () => {
    expect(goalProgress(goal({ status: "done" }), [ms("a", 0, true), ms("b", 1)]).pct).toBe(100);
  });
  it("averages over live goals and skips paused ones", () => {
    const a = { goal: goal(), milestones: [ms("a", 0, true), ms("b", 1, true)] };
    const b = { goal: goal({ id: "g2" }), milestones: [ms("c", 0), ms("d", 1)] };
    const p = { goal: goal({ id: "g3", status: "paused" }), milestones: [ms("e", 0)] };
    expect(overallProgress([a, b, p])).toEqual({ pct: 50, active: 2, done: 0 });
    expect(overallProgress([])).toEqual({ pct: 0, active: 0, done: 0 });
  });
});

describe("pace", () => {
  const g = goal();
  it("compares time elapsed with progress", () => {
    // Halfway through the quarter (day 45 of 89).
    expect(pace(g, { done: 3, total: 4, pct: 75 }, "2027-02-14")).toBe("ahead");
    expect(pace(g, { done: 2, total: 4, pct: 50 }, "2027-02-14")).toBe("on-track");
    expect(pace(g, { done: 0, total: 4, pct: 0 }, "2027-02-14")).toBe("behind");
  });
  it("has nothing to say without a finish line, before the start, or when not active", () => {
    expect(pace(goal({ due_date: null }), { done: 0, total: 1, pct: 0 }, "2027-02-01")).toBeNull();
    expect(pace(g, { done: 0, total: 1, pct: 0 }, "2026-12-21")).toBe("not-started");
    expect(pace(goal({ status: "done" }), { done: 1, total: 1, pct: 100 }, "2027-02-01")).toBeNull();
  });
});

describe("year roadmap", () => {
  it("places a bar as fractions of the year", () => {
    const bar = roadmapBar({ start_date: "2027-01-01", due_date: "2027-03-31" }, 2027)!;
    expect(bar.left).toBe(0);
    expect(bar.width).toBeCloseTo(90 / 365, 5);
    expect(bar.startsBefore).toBe(false);
  });
  it("clips goals that run into other years and drops ones outside", () => {
    const bar = roadmapBar({ start_date: "2026-10-01", due_date: "2028-02-01" }, 2027)!;
    expect(bar.left).toBe(0);
    expect(bar.width).toBeCloseTo(1, 5);
    expect(bar.startsBefore).toBe(true);
    expect(bar.endsAfter).toBe(true);
    expect(roadmapBar({ start_date: "2025-01-01", due_date: "2025-06-01" }, 2027)).toBeNull();
    expect(roadmapBar({ start_date: "2028-01-01", due_date: null }, 2027)).toBeNull();
  });
  it("runs a goal without a finish line to the end of the year", () => {
    const bar = roadmapBar({ start_date: "2027-07-01", due_date: null }, 2027)!;
    expect(bar.openEnd).toBe(true);
    expect(bar.left + bar.width).toBeCloseTo(1, 5);
  });
  it("gives a date's place in the year", () => {
    expect(yearFraction("2027-01-01", 2027)).toBe(0);
    expect(yearFraction("2027-07-02", 2027)).toBeCloseTo(182 / 365, 5);
    expect(yearFraction("2028-01-01", 2027)).toBeNull();
  });
});

describe("next milestones", () => {
  it("offers the first open step of each active goal, soonest date first", () => {
    const a = { goal: goal({ id: "a", created_at: "2026-12-01T00:00:00Z" }), milestones: [ms("a1", 0, true, null, "a"), ms("a2", 1, false, "2027-02-10", "a"), ms("a3", 2, false, "2027-01-01", "a")] };
    const b = { goal: goal({ id: "b", title: "Half marathon", created_at: "2026-12-02T00:00:00Z" }), milestones: [ms("b1", 0, false, "2027-01-20", "b")] };
    const c = { goal: goal({ id: "c", created_at: "2026-12-03T00:00:00Z" }), milestones: [ms("c1", 0, false, null, "c")] };
    const done = { goal: goal({ id: "d", status: "done" }), milestones: [ms("d1", 0, false, "2027-01-02", "d")] };
    const out = nextMilestones([a, b, c, done], "2027-01-15", 5);
    expect(out.map((x) => x.milestone.id)).toEqual(["b1", "a2", "c1"]);
    expect(out[0].inDays).toBe(5);
    expect(out[1].inDays).toBe(26);
    expect(out[2].inDays).toBeNull();
    expect(nextMilestones([a, b, c], "2027-01-15", 2)).toHaveLength(2);
  });
  it("labels due dates", () => {
    expect(dueLabel(0, "2027-01-15")).toBe("today");
    expect(dueLabel(1, "2027-01-16")).toBe("tomorrow");
    expect(dueLabel(-3, "2027-01-12")).toBe("3 days ago");
    expect(dueLabel(null, null)).toBe("");
    expect(dueLabel(20, "2027-02-04", "en-GB")).toBe("4 Feb");
  });
});

describe("the climb", () => {
  it("walks the trail from base camp to the summit", () => {
    expect(trailPoint(0)).toEqual({ x: 30, y: 150 });
    expect(trailPoint(100)).toEqual({ x: 334, y: 34 });
    expect(trailPoint(50)).toEqual({ x: 190, y: 92 });
    expect(trailPoint(-5)).toEqual({ x: 30, y: 150 });
    expect(trailPoint(120)).toEqual({ x: 334, y: 34 });
    const mid = trailPoint(12.5);
    expect(mid.x).toBeGreaterThan(30);
    expect(mid.x).toBeLessThan(110);
  });
});
