import { describe, expect, it } from "vitest";
import { loadAndReadiness, nextWeight, plannedSets, sessionMuscles, weekGaps } from "./training";
import { LIBRARY } from "@/modules/fitness/library";
import { MUSCLES, type Muscle } from "./muscles";
import type { PlanDay } from "@/modules/recomp/plan";

const id = (family: string) => LIBRARY.find((e) => e.family === family && e.unit === "reps")!.id;
const upper: PlanDay = { dow: 0, kind: "strength", title: "Upper body", minutes: 45, session: "upper", exercises: [{ id: id("bench"), name: "Bench", sets: 3, reps: "8–12" }, { id: id("row"), name: "Row", sets: 3, reps: "8–12" }] };
const lower: PlanDay = { dow: 1, kind: "strength", title: "Lower body", minutes: 45, session: "lower", exercises: [{ id: id("squat"), name: "Squat", sets: 3, reps: "8–12" }] };
const none = () => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;

describe("training on the Body tab", () => {
  it("knows today's main and helping muscles", () => {
    const m = sessionMuscles(upper.exercises);
    expect(m.main).toEqual(expect.arrayContaining(["chest"]));
    expect(m.help).not.toContain("chest");
  });
  it("counts the plan's sets per muscle", () => {
    expect(plannedSets([upper, lower]).chest).toBe(3);
  });
  it("points a gap at the next session that works it", () => {
    const done = { ...none(), chest: 10, upper_back: 10, lats: 8, shoulders: 8, quads: 8, glutes: 7 };
    const gaps = weekGaps(done, [lower], null);
    const ham = gaps.find((g) => g.muscle === "hamstrings")!;
    expect(ham.day?.title).toBe("Lower body");
    expect(ham.move).not.toBeNull();
    expect(gaps.some((g) => g.muscle === "chest")).toBe(false);
  });
  it("adds weight only when every set at the top weight reached the top of the range", () => {
    expect(nextWeight("8–12", [{ weight: 50, reps: 12 }, { weight: 50, reps: 12 }, { weight: 50, reps: 12 }])).toEqual({ weight: 52.5, up: true });
    expect(nextWeight("8–12", [{ weight: 50, reps: 12 }, { weight: 50, reps: 9 }])).toEqual({ weight: 50, up: false });
    expect(nextWeight("8–12", [{ weight: 80, reps: 12 }, { weight: 80, reps: 12 }], true)).toEqual({ weight: 85, up: true });
    expect(nextWeight("8–12", [])).toBeNull();
  });
  it("compares readiness after hard and easy days", () => {
    const days = ["d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8"];
    const load = new Map([["d1", 60], ["d3", 60], ["d5", 60]]);
    const ready = new Map([["d1", 70], ["d2", 55], ["d3", 72], ["d4", 56], ["d5", 71], ["d6", 54], ["d7", 70], ["d8", 72]]);
    const r = loadAndReadiness(days, load, ready);
    expect(r.afterHard).toBe(55);
    expect(r.afterEasy).toBe(71);
    expect(r.series[0]).toEqual({ day: "d1", load: 60, ready: 70 });
  });
});
