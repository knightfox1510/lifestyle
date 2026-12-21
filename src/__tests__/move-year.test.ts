import { describe, expect, it } from "vitest";
import { moveLevel, moveYear } from "@/modules/fitness/year";

describe("year of movement", () => {
  it("levels a day by work, then steps", () => {
    expect(moveLevel({ date: "", sessions: 0, minutes: 0, lifted: false, steps: 3000 })).toBe(0);
    expect(moveLevel({ date: "", sessions: 0, minutes: 0, lifted: false, steps: 9000 })).toBe(1);
    expect(moveLevel({ date: "", sessions: 1, minutes: 20, lifted: false, steps: null })).toBe(2);
    expect(moveLevel({ date: "", sessions: 1, minutes: 0, lifted: true, steps: null })).toBe(3);
    expect(moveLevel({ date: "", sessions: 1, minutes: 90, lifted: false, steps: null })).toBe(4);
  });
  it("counts sessions, moving days and the longest run up to today", () => {
    const y = moveYear({ year: 2026, today: "2026-01-10", workouts: [{ performed_on: "2026-01-02", duration_minutes: 45 }, { performed_on: "2026-01-03", duration_minutes: 30 }], liftDays: new Set(["2026-01-04", "2026-01-03"]), steps: new Map([["2026-01-05", 8000]]) });
    expect(y.days).toHaveLength(10);
    expect(y.sessions).toBe(3);
    expect(y.moving).toBe(4);
    expect(y.longestRun).toBe(4);
    expect(y.startDow).toBe(3); // 1 Jan 2026 is a Thursday
    expect(y.months[0]).toBe(3);
  });
});
