import { describe, expect, it } from "vitest";
import { e1rm, exerciseInfo, setsByMuscle, topLifts, weeklyBand, weeklyVolume, type StrengthSet } from "@/modules/body/muscles";
import { composition, proteinTarget, readiness, recompVerdict, weeklyRate } from "@/modules/body/recomp";

const set = (performed_on: string, exercise: string, muscle: StrengthSet["muscle"], weight_kg: number | null, reps: number): StrengthSet => ({ performed_on, exercise, muscle, weight_kg, reps });
const weekOf = (d: string) => d.slice(0, 8) + (Number(d.slice(8)) <= 7 ? "01" : Number(d.slice(8)) <= 14 ? "08" : "15");

describe("strength", () => {
  it("knows common lifts, case-insensitively", () => {
    expect(exerciseInfo("deadlift")?.muscle).toBe("hamstrings");
    expect(exerciseInfo("Unknown thing")).toBeNull();
  });
  it("counts the main muscle as a set and helpers as half", () => {
    const m = setsByMuscle([set("2026-03-02", "Bench press", "chest", 60, 8), set("2026-03-02", "Bench press", "chest", 60, 8), set("2026-02-01", "Bench press", "chest", 60, 8)], "2026-03-01");
    expect(m.chest).toBe(2);
    expect(m.triceps).toBe(1);
    expect(m.quads).toBe(0);
  });
  it("custom exercises count for their muscle only", () => {
    expect(setsByMuscle([set("2026-03-02", "Cossack squat", "quads", null, 10)], "2026-03-01").glutes).toBe(0);
  });
  it("bands weekly sets", () => {
    expect([0, 2, 6, 12, 25].map(weeklyBand)).toEqual(["none", "low", "some", "good", "high"]);
  });
  it("estimates a one-rep max (Epley), skipping very high reps", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 5)).toBeCloseTo(116.7, 1);
    expect(e1rm(40, 20)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
  it("tracks the best estimate per week for the most-logged lifts", () => {
    const sets = [set("2026-03-02", "Deadlift", "hamstrings", 100, 5), set("2026-03-03", "Deadlift", "hamstrings", 110, 3), set("2026-03-09", "Deadlift", "hamstrings", 115, 3), set("2026-03-09", "Curl", "biceps", 12, 10)];
    const [top] = topLifts(sets, weekOf);
    expect(top.name).toBe("Deadlift");
    expect(top.trend).toHaveLength(2);
    expect(top.latest).toBeGreaterThan(top.trend[0]);
  });
  it("adds up weekly volume", () => {
    expect(weeklyVolume([set("2026-03-02", "Squat", "quads", 100, 5), set("2026-03-09", "Squat", "quads", 50, 10)], ["2026-03-01", "2026-03-08"], weekOf)).toEqual([500, 500]);
  });
});

describe("recomp", () => {
  it("fits a weekly rate", () => {
    expect(weeklyRate([{ date: "2026-03-01", value: 80 }, { date: "2026-03-08", value: 79.5 }, { date: "2026-03-15", value: 79 }])).toBeCloseTo(-0.5, 2);
    expect(weeklyRate([{ date: "2026-03-01", value: 80 }])).toBeNull();
  });
  it("splits lean and fat mass", () => {
    expect(composition(80, 25)).toEqual({ fatKg: 20, leanKg: 60 });
    expect(proteinTarget(80)).toBe(128);
  });
  it("judges the pace", () => {
    expect(recompVerdict({ weightRate: -0.5, weightKg: 80, fatRate: null })).toBe("on_track");
    expect(recompVerdict({ weightRate: -1.2, weightKg: 80, fatRate: null })).toBe("too_fast");
    expect(recompVerdict({ weightRate: 0, weightKg: 80, fatRate: -0.3 })).toBe("on_track");
    expect(recompVerdict({ weightRate: 0, weightKg: 80, fatRate: null })).toBe("stalled");
    expect(recompVerdict({ weightRate: 0.4, weightKg: 80, fatRate: null })).toBe("gaining");
    expect(recompVerdict({ weightRate: null, weightKg: 80, fatRate: null })).toBe("early");
  });
  it("scores readiness against your own normal", () => {
    const base = Array.from({ length: 10 }, (_, i) => ({ day: `2026-03-${String(i + 1).padStart(2, "0")}`, hrv_ms: 60, resting_hr: 55, sleep_minutes: 420 }));
    const good = readiness([...base, { day: "2026-03-11", hrv_ms: 70, resting_hr: 52, sleep_minutes: 480 }], "2026-03-11")!;
    const bad = readiness([...base, { day: "2026-03-11", hrv_ms: 45, resting_hr: 62, sleep_minutes: 300 }], "2026-03-11")!;
    expect(good.score).toBeGreaterThan(70);
    expect(bad.score).toBeLessThan(40);
    expect(readiness(base.slice(0, 3), "2026-03-03")).toBeNull();
  });
});

import { goalPace } from "@/modules/body/recomp";
describe("goal pace", () => {
  const base = { latest: 80, target: 74, today: "2026-01-01", bodyFat: 25, targetBodyFat: 18 };
  it("works out the needed pace and the ETA", () => {
    const g = goalPace({ ...base, targetDate: "2026-04-01", rate: -0.47 });
    expect(g.needKgPerWeek).toBeCloseTo(-0.47, 1);
    expect(g.status).toBe("on_track");
    expect(g.eta! > "2026-03-01").toBe(true);
    expect(g.fatToGo).toBe(7);
  });
  it("says ahead, behind, wrong way and reached", () => {
    expect(goalPace({ ...base, targetDate: "2026-04-01", rate: -0.8 }).status).toBe("ahead");
    expect(goalPace({ ...base, targetDate: "2026-04-01", rate: -0.2 }).status).toBe("behind");
    expect(goalPace({ ...base, targetDate: "2026-04-01", rate: 0.1 }).status).toBe("wrong_way");
    expect(goalPace({ ...base, latest: 74.1, targetDate: null, rate: -0.3 }).status).toBe("reached");
    expect(goalPace({ ...base, targetDate: null, rate: -0.5 }).status).toBe("no_date");
  });
});
