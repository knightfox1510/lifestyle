import { describe, expect, it } from "vitest";
import { addDays, pixelStats, reviewWeek, weekDays, weekStart, yearPixels } from "@/modules/goals/review";
import type { FocusSession, Goal, GoalMilestone, Task } from "@/lib/types";

const goal = (o: Partial<Goal> & { id: string }): Goal => ({
  owner_id: "u", household_id: "h", scope: "personal", area: "health", title: o.id, why: null, start_date: "2026-12-01",
  due_date: null, status: "active", completed_at: null, created_at: "2026-12-01T00:00:00Z", ...o,
});
const step = (o: Partial<GoalMilestone> & { id: string; goal_id: string }): GoalMilestone => ({ title: o.id, due_date: null, done_at: null, position: 0, created_at: "2026-12-01T00:00:00Z", ...o });
const task = (o: Partial<Task> & { id: string }): Task => ({ owner_id: "u", household_id: "h", goal_id: null, title: o.id, due_date: null, est_minutes: 25, planned_date: null, planned_start: null, done_at: null, repeat: null, parent_id: null, spawned_at: null, created_at: "2026-12-01T00:00:00Z", ...o });
const sess = (o: Partial<FocusSession> & { id: string }): FocusSession => ({
  owner_id: "u", household_id: "h", goal_id: null, task_id: null, theme: "fire", planned_minutes: 25,
  started_at: "2026-12-15T09:00:00Z", ended_at: "2026-12-15T09:25:00Z", completed: true, ...o,
});

describe("weeks", () => {
  it("finds the Monday, across month and year ends", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21"); // a Monday
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // the Sunday after it
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // a Friday
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(weekDays("2026-12-28")[6]).toBe("2027-01-03");
  });
});

describe("reviewWeek", () => {
  const start = "2026-12-14"; // Monday
  const base = { start, tz: "UTC", goals: [], tasks: [], sessions: [], days: [] };

  it("is quiet when nothing happened", () => {
    const r = reviewWeek(base);
    expect(r.tone).toBe("quiet");
    expect(r.focus.bestDay).toBeNull();
    expect(r.moods.average).toBeNull();
  });

  it("counts steps, finished goals, tasks and focus inside the week only", () => {
    const g1 = goal({ id: "run", completed_at: "2026-12-16T10:00:00Z", status: "done" });
    const g2 = goal({ id: "save", area: "money" });
    const r = reviewWeek({
      ...base,
      goals: [
        { goal: g1, milestones: [step({ id: "a", goal_id: "run", done_at: "2026-12-15T07:00:00Z" }), step({ id: "b", goal_id: "run", done_at: "2026-12-16T07:00:00Z" })] },
        { goal: g2, milestones: [step({ id: "c", goal_id: "save", done_at: "2026-12-07T07:00:00Z" }), step({ id: "d", goal_id: "save", due_date: "2026-12-24" }), step({ id: "e", goal_id: "save", due_date: "2026-12-30" })] },
      ],
      tasks: [task({ id: "t1", done_at: "2026-12-14T10:00:00Z" }), task({ id: "t2", done_at: "2026-12-22T10:00:00Z" }), task({ id: "t3" })],
      sessions: [
        sess({ id: "s1" }),
        sess({ id: "s2", started_at: "2026-12-17T09:00:00Z", ended_at: "2026-12-17T10:00:00Z", planned_minutes: 60 }),
        sess({ id: "s3", started_at: "2026-12-08T09:00:00Z", ended_at: "2026-12-08T09:25:00Z" }), // last week
        sess({ id: "s4", completed: false, started_at: "2026-12-18T09:00:00Z", ended_at: "2026-12-18T09:10:00Z" }),
      ],
    });
    expect(r.stepsDone).toBe(2); // the one from 7 Dec is last week's
    expect(r.goalsFinished).toEqual([{ id: "run", title: "run" }]);
    expect(r.tasksDone).toBe(1);
    expect(r.focus.minutes).toBe(25 + 60 + 10);
    expect(r.focus.sessions).toBe(2);
    expect(r.focus.emberDays).toBe(3);
    expect(r.focus.bestDay).toBe("2026-12-17");
    expect(r.moved).toEqual([{ id: "run", title: "run", area: "health", steps: 2 }]);
    expect(r.nextWeek.map((n) => n.id)).toEqual(["d"]); // 24 Dec is next week, 30 Dec is later
    expect(r.tone).toBe("strong");
  });

  it("uses the person's own time zone for the day a thing happened", () => {
    // 20:00 UTC on Sunday 20 Dec is already Monday 21 Dec in Kolkata, so it is next week.
    const s = sess({ id: "late", started_at: "2026-12-20T20:00:00Z", ended_at: "2026-12-20T20:25:00Z" });
    expect(reviewWeek({ ...base, start, tz: "UTC", sessions: [s] }).focus.sessions).toBe(1);
    expect(reviewWeek({ ...base, start, tz: "Asia/Kolkata", sessions: [s] }).focus.sessions).toBe(0);
  });

  it("averages moods and counts days written", () => {
    const r = reviewWeek({ ...base, days: [
      { date: "2026-12-14", mood: 4, hasText: true }, { date: "2026-12-15", mood: 2, hasText: false },
      { date: "2026-12-16", mood: null, hasText: true }, { date: "2026-12-30", mood: 5, hasText: true },
    ] });
    expect(r.moods).toEqual({ average: 3, logged: 2, wrote: 2 });
  });
});

describe("year in pixels", () => {
  it("lays out twelve months with the right lengths, leap years included", () => {
    const g = yearPixels(2028, [], "2028-03-01");
    expect(g).toHaveLength(12);
    expect(g[1]).toHaveLength(29);
    expect(g[3]).toHaveLength(30);
    expect(yearPixels(2027, [], "2027-01-01")[1]).toHaveLength(28);
  });
  it("places moods, flags the future and summarises", () => {
    const g = yearPixels(2027, [
      { date: "2027-01-01", mood: 5, hasText: true }, { date: "2027-01-02", mood: 3, hasText: false },
      { date: "2027-01-03", mood: null, hasText: true }, { date: "2027-01-05", mood: 1, hasText: false },
    ], "2027-01-04");
    expect(g[0][0]).toMatchObject({ date: "2027-01-01", mood: 5 });
    expect(g[0][4].future).toBe(true);
    expect(g[0][3].future).toBe(false);
    const s = pixelStats(g);
    expect(s.logged).toBe(4);
    expect(s.average).toBe(3);
    expect(s.counts).toEqual([1, 0, 1, 0, 1]);
    expect(s.longestRun).toBe(3); // 1st to 3rd; the 4th is empty
  });
});

import { journalDays } from "@/modules/goals/review";
describe("journalDays", () => {
  it("merges check-in moods with journal entries, the journal winning", () => {
    const d = journalDays(
      [{ entry_date: "2027-01-02", body: "words", mood: 5 }, { entry_date: "2027-01-03", body: "  ", mood: null }, { entry_date: "2027-01-04", body: "x", mood: null }],
      [{ checkin_date: "2027-01-01", mood: 2 }, { checkin_date: "2027-01-02", mood: 1 }, { checkin_date: "2027-01-04", mood: 4 }, { checkin_date: "2027-01-05", mood: null }],
    );
    expect(d).toEqual([
      { date: "2027-01-01", mood: 2, hasText: false },
      { date: "2027-01-02", mood: 5, hasText: true },
      { date: "2027-01-03", mood: null, hasText: false },
      { date: "2027-01-04", mood: 4, hasText: true },
    ]);
  });
});
