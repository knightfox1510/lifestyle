import { describe, expect, it } from "vitest";
import { clockMMSS, climbFor, focusedMinutes, minutesOn, planDay, secondsLeft, sessionProgress, taskBlocks, todaysTasks, weekEmbers } from "@/modules/goals/plan";
import type { FocusSession, Task } from "@/lib/types";

const task = (o: Partial<Task> & { id: string }): Task => ({
  owner_id: "u", household_id: "h", goal_id: null, title: o.id, due_date: null, est_minutes: 30,
  planned_date: null, planned_start: null, done_at: null, repeat: null, parent_id: null, spawned_at: null, created_at: "2026-12-01T00:00:00Z", ...o,
});
const sess = (o: Partial<FocusSession> & { id: string }): FocusSession => ({
  owner_id: "u", household_id: "h", goal_id: null, task_id: null, theme: "climb", planned_minutes: 25,
  started_at: "2026-12-21T09:00:00Z", ended_at: "2026-12-21T09:25:00Z", completed: true, ...o,
});

describe("planDay", () => {
  it("puts tasks into gaps between meetings, due soonest first", () => {
    const busy = [{ start: 9 * 60, end: 10 * 60 }];
    const { placed, left } = planDay({
      date: "2026-12-21", busy, from: 8 * 60,
      tasks: [task({ id: "late", due_date: "2026-12-30", est_minutes: 60 }), task({ id: "soon", due_date: "2026-12-22", est_minutes: 45 })],
    });
    expect(left).toEqual([]);
    expect(placed[0]).toEqual({ taskId: "soon", start: "08:00", end: "08:45" }); // the gap before the meeting
    expect(placed[1]).toEqual({ taskId: "late", start: "10:00", end: "11:00" }); // the 60m task needs the gap after it
  });
  it("never overlaps meetings and reports what does not fit", () => {
    const busy = [{ start: 8 * 60 + 30, end: 20 * 60 }];
    const { placed, left } = planDay({ date: "2026-12-21", busy, tasks: [task({ id: "a", est_minutes: 90 }), task({ id: "b", est_minutes: 20 })] });
    expect(placed.map((p) => p.taskId)).toEqual(["b"]);
    expect(placed[0].end <= "08:30").toBe(true);
    expect(left.map((t) => t.id)).toEqual(["a"]);
  });
  it("treats tasks that already have a time as busy and skips done ones", () => {
    const fixed = task({ id: "fixed", planned_date: "2026-12-21", planned_start: "08:00", est_minutes: 60 });
    const { placed } = planDay({ date: "2026-12-21", busy: [], tasks: [fixed, task({ id: "n", est_minutes: 30 }), task({ id: "d", done_at: "2026-12-20T00:00:00Z" })] });
    expect(placed).toHaveLength(1);
    expect(placed[0].start >= "09:00").toBe(true);
    expect(taskBlocks([fixed], "2026-12-21")).toEqual([{ start: 480, end: 540 }]);
    expect(taskBlocks([fixed], "2026-12-22")).toEqual([]);
  });
  it("does not offer times before `from`", () => {
    const { placed } = planDay({ date: "2026-12-21", busy: [], from: 14 * 60, tasks: [task({ id: "x" })] });
    expect(placed[0].start).toBe("14:00");
  });
});

describe("todaysTasks", () => {
  it("orders timed tasks by clock and keeps untimed apart", () => {
    const r = todaysTasks([
      task({ id: "b", planned_date: "2026-12-21", planned_start: "11:00" }),
      task({ id: "a", planned_date: "2026-12-21", planned_start: "09:00" }),
      task({ id: "u", planned_date: "2026-12-21" }),
      task({ id: "o", planned_date: "2026-12-22", planned_start: "09:00" }),
    ], "2026-12-21");
    expect(r.timed.map((t) => t.id)).toEqual(["a", "b"]);
    expect(r.untimed.map((t) => t.id)).toEqual(["u"]);
  });
});

describe("focus maths", () => {
  it("counts a finished session in full and an abandoned one by time run", () => {
    expect(focusedMinutes(sess({ id: "1" }))).toBe(25);
    expect(focusedMinutes(sess({ id: "2", completed: false, ended_at: "2026-12-21T09:10:00Z" }))).toBe(10);
    expect(focusedMinutes(sess({ id: "3", ended_at: null }))).toBe(0);
  });
  it("sums minutes per local day and builds the week of embers", () => {
    const s = [sess({ id: "1" }), sess({ id: "2", started_at: "2026-12-19T09:00:00Z", ended_at: "2026-12-19T09:25:00Z" })];
    expect(minutesOn(s, "2026-12-21", "UTC")).toBe(25);
    const w = weekEmbers(s, "2026-12-21", "UTC");
    expect(w).toHaveLength(7);
    expect(w[6]).toEqual({ date: "2026-12-21", minutes: 25 });
    expect(w[4].minutes).toBe(25);
    expect(w[0].date).toBe("2026-12-15");
  });
  it("climbs one stop per finished session, four to a summit", () => {
    const five = Array.from({ length: 5 }, (_, i) => sess({ id: String(i), goal_id: "g" }));
    expect(climbFor(five, "g")).toEqual({ stop: 1, summits: 1 });
    expect(climbFor(five, "other")).toEqual({ stop: 0, summits: 0 });
    expect(climbFor([sess({ id: "x", goal_id: "g", completed: false })], "g").stop).toBe(0);
  });
  it("works out time left from the start, not from a ticking counter", () => {
    const s = { started_at: "2026-12-21T09:00:00Z", planned_minutes: 25 };
    const t0 = Date.parse(s.started_at);
    expect(secondsLeft(s, t0)).toBe(1500);
    expect(secondsLeft(s, t0 + 600000)).toBe(900);
    expect(secondsLeft(s, t0 + 9999999)).toBe(0);
    expect(sessionProgress(s, t0 + 750000)).toBeCloseTo(0.5);
    expect(clockMMSS(905)).toBe("15:05");
  });
});
