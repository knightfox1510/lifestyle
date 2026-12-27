import { describe, expect, it } from "vitest";
import { weekSessions, weekTally } from "./week";

describe("the week's tally", () => {
  it("walks are not training sessions; a class counts as the plan's activity", () => {
    const week = ["2027-01-04", "2027-01-05"];
    const logs = [
      ...Array.from({ length: 5 }, (_, i) => ({ id: `w${i}`, performed_on: "2027-01-04", class_id: null, kind: "walk" as const, title: "Walk", status: "done" as const, duration_minutes: 20 })),
      { id: "y", performed_on: "2027-01-05", class_id: null, kind: "yoga" as const, title: "Yoga", status: "done" as const, duration_minutes: 60 },
    ];
    const plan = [{ date: "2027-01-04", title: "Gym", minutes: 45, group: "strength" as const }, { date: "2027-01-05", title: "Badminton", minutes: 45, group: "sport" as const }];
    const days = weekSessions({ week, today: "2027-01-05", classes: [], logs, liftDays: new Set(), plan });
    // The yoga counts as Tuesday's activity: no separate badminton.
    expect(days[1].map((s) => s.title)).toEqual(["Yoga"]);
    const t = weekTally(days);
    expect(t).toMatchObject({ done: 1, planned: 2, walks: 5, walkMinutes: 100, skipped: 0 });
  });
});
