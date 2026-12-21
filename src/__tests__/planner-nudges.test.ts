import { describe, expect, it } from "vitest";
import { choresNudge, journalNudge, morningNudge } from "@/modules/planner/nudges";

const t = (k: string, v?: Record<string, string | number>) => k.replace(/\{(\w+)\}/g, (_, n) => String(v?.[n]));

describe("planner nudges", () => {
  it("leads with the most overdue step and counts the rest", () => {
    const n = morningNudge({ steps: [{ title: "B", goal: "G2", days: 0 }, { title: "A", goal: "G1", days: -3 }, { title: "later", goal: "G", days: 4 }], openTasks: 5, plannedToday: 0 }, t)!;
    expect(n.title).toBe("🏔️ 2 steps need you");
    expect(n.body).toBe("A and 1 more");
    expect(n.url).toBe("/plan");
  });

  it("names a single late step with its goal", () => {
    const n = morningNudge({ steps: [{ title: "Draft", goal: "Book", days: -1 }], openTasks: 0, plannedToday: 0 }, t)!;
    expect([n.title, n.body]).toEqual(["🏔️ A step is late", "Draft · Book"]);
  });

  it("offers to plan the day only when tasks wait and none is planned", () => {
    expect(morningNudge({ steps: [{ title: "x", goal: "g", days: 2 }], openTasks: 3, plannedToday: 0 }, t)?.url).toBe("/plan/tasks");
    expect(morningNudge({ steps: [], openTasks: 3, plannedToday: 1 }, t)).toBeNull();
    expect(morningNudge({ steps: [], openTasks: 0, plannedToday: 0 }, t)).toBeNull();
  });

  it("only nags about chores that are due and yours (or anyone's)", () => {
    const chores = [
      { name: "Bins", days: -1, assignedTo: "me" },
      { name: "Dishes", days: 0, assignedTo: null },
      { name: "Mop", days: 0, assignedTo: "her" },
      { name: "Later", days: 2, assignedTo: "me" },
    ];
    const n = choresNudge(chores, "me", t)!;
    expect([n.title, n.body]).toEqual(["🧹 2 chores are due", "Bins and 1 more, 1 late"]);
    expect(choresNudge([chores[2], chores[3]], "me", t)).toBeNull();
  });

  it("asks about the journal only when nothing is written", () => {
    expect(journalNudge(false, t)?.url).toBe("/journal");
    expect(journalNudge(true, t)).toBeNull();
  });
});

import { plannerWeekLine } from "@/modules/planner/week";
describe("planner week line", () => {
  const base = { steps: 0, tasks: 0, focusMin: 0, journalDays: 0, choresYou: 0, choresThem: 0, partner: null };
  it("says nothing when nothing happened", () => expect(plannerWeekLine(base)).toBeNull());
  it("sums up the week in one line", () => {
    expect(plannerWeekLine({ steps: 1, tasks: 7, focusMin: 260, journalDays: 3, choresYou: 12, choresThem: 9, partner: "Priya" })).toBe(
      "Planner: 1 goal step ticked, 7 tasks done, 4h 20m focused, 3 days journalled. Chores: you 12 pts, Priya 9 pts.",
    );
  });
  it("covers a week with only chores", () => expect(plannerWeekLine({ ...base, choresYou: 3 })).toBe("Chores: you 3 pts."));
});
