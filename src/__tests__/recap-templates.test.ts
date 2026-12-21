import { describe, expect, it } from "vitest";
import { longestRun, recapYear } from "@/modules/goals/recap";
import { GOAL_TEMPLATES } from "@/modules/goals/templates";
import { GOAL_AREAS, parseSteps } from "@/modules/goals/logic";
import type { FocusSession, Goal, GoalMilestone } from "@/lib/types";

const goal = (id: string, o: Partial<Goal> = {}) => ({ id, owner_id: "me", household_id: "h", scope: "personal", area: "work", title: `G${id}`, why: null, start_date: "2027-01-01", due_date: null, status: "active", completed_at: null, created_at: "2027-01-01", ...o }) as Goal;
const step = (id: string, goal_id: string, done: string | null) => ({ id, goal_id, title: id, due_date: null, done_at: done, position: 0, created_at: "" }) as GoalMilestone;
const sess = (start: string, min: number, completed = true) => ({ id: start, started_at: start, ended_at: new Date(Date.parse(start) + min * 60000).toISOString(), planned_minutes: min, completed }) as FocusSession;
const base = { year: 2027, tz: "Asia/Kolkata", goals: [], tasks: [], sessions: [], journal: [], books: [], deposits: [], chores: { you: 0, them: 0 } };

describe("year recap", () => {
  it("is empty when nothing happened", () => expect(recapYear(base).empty).toBe(true));

  it("adds up goals, steps, tasks and ignores other years", () => {
    const r = recapYear({
      ...base,
      goals: [
        { goal: goal("1", { status: "done", completed_at: "2027-06-01T05:00:00Z" }), milestones: [step("a", "1", "2027-03-01T05:00:00Z"), step("b", "1", "2026-12-31T05:00:00Z")] },
        { goal: goal("2"), milestones: [step("c", "2", "2027-07-01T05:00:00Z"), step("d", "2", null)] },
      ],
      tasks: [{ done_at: "2027-02-01T05:00:00Z" }, { done_at: "2026-02-01T05:00:00Z" }, { done_at: null }],
    });
    expect(r.goals.finished.map((g) => g.id)).toEqual(["1"]);
    expect(r.stepsDone).toBe(2);
    expect(r.tasksDone).toBe(1);
    expect(r.goals.furthest).toEqual({ id: "1", title: "G1", pct: 100 });
    expect(r.empty).toBe(false);
  });

  it("finds focus totals, the best day and the longest run", () => {
    const r = recapYear({ ...base, sessions: [sess("2027-03-01T04:00:00Z", 25), sess("2027-03-01T08:00:00Z", 50), sess("2027-03-02T04:00:00Z", 25), sess("2027-03-04T04:00:00Z", 25), sess("2026-03-04T04:00:00Z", 99)] });
    expect(r.focus.minutes).toBe(125);
    expect(r.focus.days).toBe(3);
    expect(r.focus.bestDay).toEqual({ date: "2027-03-01", minutes: 75 });
    expect(r.focus.longestRun).toBe(2);
  });

  it("counts journal days, the average mood and the brightest day, books and money saved", () => {
    const r = recapYear({
      ...base,
      journal: [{ entry_date: "2027-01-02", mood: 5, hasText: true }, { entry_date: "2027-01-03", mood: 3, hasText: false }, { entry_date: "2027-01-04", mood: null, hasText: true }, { entry_date: "2026-01-04", mood: 5, hasText: true }],
      books: [{ title: "Dune", kind: "book", finished_on: "2027-05-01", rating: 5 }, { title: "Old", kind: "book", finished_on: "2026-05-01", rating: null }],
      deposits: [{ amount: 1000.5, entry_date: "2027-02-01" }, { amount: -200, entry_date: "2027-02-02" }, { amount: 500, entry_date: "2026-02-01" }],
      chores: { you: 40, them: 35 },
    });
    expect(r.journal).toEqual({ days: 3, avgMood: 4, brightest: "2027-01-02" });
    expect(r.books).toEqual({ count: 1, titles: ["Dune"] });
    expect(r.saved).toBe(1000.5);
    expect(r.chores).toEqual({ you: 40, them: 35 });
  });

  it("longestRun handles gaps, duplicates and month ends", () => {
    expect(longestRun([])).toBe(0);
    expect(longestRun(["2027-01-31", "2027-02-01", "2027-02-01", "2027-02-03"])).toBe(2);
  });
});

describe("goal templates", () => {
  it("are well formed, with unique keys and real areas", () => {
    const areas = new Set(GOAL_AREAS.map((a) => a.key));
    expect(new Set(GOAL_TEMPLATES.map((t) => t.key)).size).toBe(GOAL_TEMPLATES.length);
    for (const t of GOAL_TEMPLATES) {
      expect(areas.has(t.area)).toBe(true);
      expect(t.title.length).toBeLessThanOrEqual(120);
      expect(t.why.length).toBeLessThanOrEqual(500);
      expect(t.steps.length).toBeGreaterThanOrEqual(3);
      expect(parseSteps(t.steps.join("\n"))).toEqual(t.steps);
    }
  });
  it("cover every life area", () => expect(new Set(GOAL_TEMPLATES.map((t) => t.area)).size).toBe(6));
});
