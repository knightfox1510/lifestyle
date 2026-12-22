import { describe, expect, it } from "vitest";
import { nextWeekPlan } from "./next-week";

describe("plan next week", () => {
  it("nudges up what was light and keeps what went well", () => {
    expect(nextWeekPlan({ liftDays: 1, workouts: 1, proteinDays: 2, waterDays: 7, closedDays: 6, weightChange: -0.4 })).toEqual(["Lift 3 times", "Two walks or cardio sessions", "Hit protein on 5 days", "Close every day", "Weigh in 3 mornings"]);
    expect(nextWeekPlan({ liftDays: 4, workouts: 3, proteinDays: null, waterDays: null, closedDays: null, weightChange: null })).toEqual(["Lift 4 times again"]);
  });
  it("suggests nothing you don't track", () => {
    expect(nextWeekPlan({ liftDays: null, workouts: null, proteinDays: null, waterDays: null, closedDays: null, weightChange: null })).toEqual([]);
  });
});
