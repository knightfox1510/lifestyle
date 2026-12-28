import { describe, expect, it } from "vitest";
import { DEFAULT_GYM as gym, lighter, platesPerSide, roundToGym, stalled, suggest, warmups, type LiftDay } from "./workout";

const day = (d: string, kg: number | null, reps: number[]): LiftDay => ({ day: d, sets: reps.map((r) => ({ weight: kg, reps: r })) });
const base = { reps: "8–12", sets: 3, equipment: "barbell" as const, gym };

describe("today's numbers", () => {
  it("starts from last time's weight and goes up when every rep was done", () => {
    expect(suggest({ ...base, history: [day("2027-01-04", 50, [12, 12, 12])] })).toMatchObject({ weight: 52.5, reps: [8, 8, 8], up: true });
  });
  it("keeps the weight after missed reps, starting from what was done", () => {
    const s = suggest({ ...base, history: [day("2027-01-04", 52.5, [12, 10, 7])] });
    expect(s).toMatchObject({ weight: 52.5, reps: [12, 10, 8], up: false, vars: { kg: 52.5, reps: "12, 10, 7" } });
  });
  it("has nothing to go on the first time; bodyweight moves add a rep", () => {
    expect(suggest({ ...base, history: [] })).toMatchObject({ weight: null, reps: [8, 8, 8] });
    expect(suggest({ ...base, equipment: "bodyweight", history: [day("2027-01-04", null, [12, 12, 12])] })).toMatchObject({ weight: null, reps: [13, 13, 13] });
  });
  it("uses the gym's dumbbell steps", () => {
    expect(suggest({ ...base, equipment: "dumbbell", gym: { ...gym, dumbbellKg: 2 }, history: [day("2027-01-04", 14, [12, 12, 12])] }).weight).toBe(16);
  });
});

describe("stalls, warm-ups and plates", () => {
  const stuck = [day("2027-01-25", 30, [8, 7, 6]), day("2027-01-16", 30, [8, 8, 6]), day("2027-01-08", 30, [8, 7, 7])];
  it("calls a lift stalled after three sessions over two weeks at one weight", () => {
    expect(stalled(stuck, "8–12")).toEqual({ kg: 30, lighter: 27 });
    expect(stalled(stuck.slice(0, 2), "8–12")).toBeNull();
  });
  it("warms up heavy lifts and shows the plates", () => {
    expect(warmups(52.5, "barbell", gym)).toEqual([{ kg: 20, reps: 10 }, { kg: 32.5, reps: 6 }, { kg: 42.5, reps: 3 }]);
    expect(warmups(20, "dumbbell", gym)).toEqual([]);
    expect(platesPerSide(52.5, "barbell", gym)).toEqual([15, 1.25]);
    expect(platesPerSide(20, "barbell", gym)).toBeNull();
  });
  it("rounds to loadable weights and goes lighter", () => {
    expect(roundToGym(51.3, "barbell", gym)).toBe(52.5);
    expect(roundToGym(12, "barbell", gym)).toBe(20);
    expect(lighter(60, "barbell", gym)).toBe(55);
  });
});
