import { describe, expect, it } from "vitest";
import { TEMPLATES, isComplete, nextStep, partNow, routinesNow, stepKey } from "./routines";

describe("routines", () => {
  it("knows the part of the day", () => {
    expect(partNow(6)).toBe("morning");
    expect(partNow(14)).toBeNull();
    expect(partNow(21)).toBe("evening");
  });
  it("offers the routines for now, unfinished first", () => {
    const m = { id: "m", ...TEMPLATES.morning };
    const e = { id: "e", ...TEMPLATES.evening };
    const any = { id: "a", name: "Any", emoji: "✨", part: "any" as const, steps: [{ key: "x", kind: "custom" as const, label: "x" }] };
    const done: Record<string, string[]> = { m: TEMPLATES.morning.steps.map((s) => s.key), a: [] };
    expect(routinesNow([m, e, any], 7, (r) => done[r.id] ?? []).map((r) => r.id)).toEqual(["a", "m"]);
    expect(routinesNow([m, e, any], 14, () => [])).toEqual([]);
  });
  it("walks the steps", () => {
    const s = TEMPLATES.morning.steps;
    expect(nextStep(s, [])?.key).toBe("water");
    expect(nextStep(s, ["water", "supps"])?.key).toBe("weigh");
    expect(isComplete(s, s.map((x) => x.key))).toBe(true);
    expect(nextStep(s, s.map((x) => x.key))).toBeNull();
    expect(stepKey("timer", ["timer1", "timer2"])).toBe("timer3");
  });
});
