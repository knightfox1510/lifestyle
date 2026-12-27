import { describe, expect, it } from "vitest";
import { classifySession, kindFromTitle } from "./health-connect";

describe("what a band's workout was", () => {
  it("trusts a specific exercise type", () => {
    expect(classifySession({ type: 70, minutes: 45 })).toEqual({ kind: "gym", title: "Strength training" });
    expect(classifySession({ type: 79, minutes: 25, title: "Morning stroll" })).toEqual({ kind: "walk", title: "Walking" });
  });
  it("reads the app's own title when the type is the generic one", () => {
    expect(classifySession({ type: 0, minutes: 30, title: "Outdoor Walking" })).toEqual({ kind: "walk", title: "Walking" });
    expect(classifySession({ type: 0, minutes: 40, title: "Indoor cycling" })).toEqual({ kind: "cycle", title: "Cycling" });
    expect(classifySession({ type: 0, minutes: 60, title: "Badminton" })).toEqual({ kind: "sport", title: "Badminton" });
    expect(kindFromTitle("Free training")).toBeNull();
  });
  it("falls back on the steps taken during it", () => {
    expect(classifySession({ type: 0, minutes: 24, steps: 2600 })).toEqual({ kind: "walk", title: "Walking" });
    expect(classifySession({ type: 0, minutes: 30, steps: 4800 })).toEqual({ kind: "run", title: "Running" });
    expect(classifySession({ type: 0, minutes: 30, steps: 400, title: "Free training" })).toEqual({ kind: "other", title: "Free training" });
    expect(classifySession({ type: 0, minutes: 30 })).toEqual({ kind: "other", title: "Workout" });
  });
});
