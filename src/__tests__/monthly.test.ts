import { describe, expect, it } from "vitest";
import { monthChange, monthRecap, recapHeadline } from "@/modules/body/monthly";

describe("monthly recap", () => {
  it("measures change inside the month only", () => {
    const pts = [{ date: "2026-02-28", value: 83 }, { date: "2026-03-02", value: 82 }, { date: "2026-03-30", value: 80.6 }];
    expect(monthChange(pts, "2026-03")).toEqual({ start: 82, end: 80.6, change: -1.4 });
    expect(monthChange(pts, "2026-02")).toBeNull();
  });
  it("calls fat loss with lean mass held a recomp, and tracks lifts", () => {
    const r = monthRecap({
      month: "2026-03",
      weights: [{ date: "2026-03-02", value: 82 }, { date: "2026-03-30", value: 80.5 }],
      waist: [],
      bodyFat: [{ date: "2026-03-02", value: 26 }, { date: "2026-03-30", value: 24.5 }],
      sets: [
        { performed_on: "2026-03-03", exercise: "Squat", muscle: "quads", weight_kg: 100, reps: 5 },
        { performed_on: "2026-03-25", exercise: "Squat", muscle: "quads", weight_kg: 105, reps: 5 },
      ],
    });
    expect(r.lean?.change).toBeGreaterThanOrEqual(0);
    expect(recapHeadline(r)).toBe("recomp");
    expect(r.lifts[0]).toMatchObject({ name: "Squat", change: 6 });
    expect(r.liftDays).toBe(2);
  });
  it("needs two weigh-ins", () => {
    expect(recapHeadline(monthRecap({ month: "2026-03", weights: [], waist: [], bodyFat: [], sets: [] }))).toBe("early");
  });
});
