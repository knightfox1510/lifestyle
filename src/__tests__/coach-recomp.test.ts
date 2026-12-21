import { describe, expect, it } from "vitest";
import { recompCoachText } from "@/modules/body/coach-text";

const weekOf = (d: string) => d.slice(0, 8) + "01";
describe("recompCoachText", () => {
  it("says nothing without data", () => {
    expect(recompCoachText({ today: "2026-03-28", weekOf, sets: [], weights: [], bodyFat: [], proteinByDay: null, proteinGoal: null, wearable: null, from28: "2026-03-01", last7: [] })).toBeNull();
  });
  it("describes pace, protein and lifting", () => {
    const text = recompCoachText({
      today: "2026-03-28",
      weekOf,
      sets: [{ performed_on: "2026-03-10", exercise: "Deadlift", muscle: "hamstrings", weight_kg: 100, reps: 5 }],
      weights: [{ date: "2026-03-01", value: 82 }, { date: "2026-03-14", value: 81.2 }, { date: "2026-03-27", value: 80.4 }],
      bodyFat: [{ date: "2026-03-27", value: 25 }],
      proteinByDay: new Map([["2026-03-26", 140], ["2026-03-27", 90]]),
      proteinGoal: null,
      wearable: null,
      from28: "2026-03-01",
      last7: ["2026-03-21", "2026-03-22", "2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27"],
    })!;
    expect(text).toContain("on track");
    expect(text).toContain("lean 60.3 kg");
    expect(text).toContain("target 129 g a day (1.6 g per kg); hit on 1 of 2");
    expect(text).toContain("hamstrings 0.3");
    expect(text).toContain("Deadlift");
  });
});
