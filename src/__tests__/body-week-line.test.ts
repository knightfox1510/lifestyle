import { describe, expect, it } from "vitest";
import { bodyWeekLine } from "@/modules/body/week-line";

describe("bodyWeekLine", () => {
  it("says nothing without data", () => {
    expect(bodyWeekLine({ kgChange: null, proteinGoal: null, days: [], liftDays: 0, sets: 0, bestLift: null, readinessAvg: null })).toBeNull();
  });
  it("spots protein falling short on rest days", () => {
    const line = bodyWeekLine({
      kgChange: -0.4,
      proteinGoal: 128,
      days: [
        { date: "a", protein: 135, trained: true },
        { date: "b", protein: 140, trained: true },
        { date: "c", protein: 90, trained: false },
        { date: "d", protein: 95, trained: false },
      ],
      liftDays: 2,
      sets: 24,
      bestLift: { name: "Squat", change: 3 },
      readinessAvg: 66,
    });
    expect(line).toBe("-0.4 kg, protein hit 2 of 4 days (short on rest days: 93 g vs 138 g), 2 lifting days (24 sets), Squat est. up 3 kg, readiness 66 on average.");
  });
});
