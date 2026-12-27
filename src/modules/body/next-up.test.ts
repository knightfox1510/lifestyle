import { describe, expect, it } from "vitest";
import { nextUp, type NextUpInput } from "./next-up";

const base: NextUpInput = { hour: 14.5, readiness: 64, session: { title: "Upper body", minutes: 45, hard: true }, stepsLeft: 3560, proteinLeft: 63, waterLeftMl: 1200, nextMeal: { slot: "snack", name: "Paneer tikka" }, sleptMin: 372 };

describe("next up", () => {
  it("in the afternoon: a walk, then protein, then the session", () => {
    const n = nextUp(base);
    expect(n.map((x) => x.kind)).toEqual(["walk", "protein", "session"]);
    expect(n[0].title).toBe("A 35-minute walk");
    expect(n[1].detail).toBe("Next on your plan: Paneer tikka");
  });
  it("from late afternoon the session comes first; low readiness makes it easy", () => {
    expect(nextUp({ ...base, hour: 17 })[0].kind).toBe("session");
    expect(nextUp({ ...base, hour: 17, readiness: 41 })[0]).toMatchObject({ kind: "easy", minutes: 30 });
  });
  it("late evening is about sleep", () => {
    const n = nextUp({ ...base, hour: 22 });
    expect(n.map((x) => x.kind)).toEqual(["sleep"]);
    expect(n[0].detail).toMatch(/short/);
  });
  it("says so when everything is done", () => {
    expect(nextUp({ ...base, session: null, stepsLeft: 200, proteinLeft: 5, waterLeftMl: 0 })).toEqual([expect.objectContaining({ kind: "done" })]);
  });
});
