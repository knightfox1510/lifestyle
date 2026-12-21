import { describe, expect, it } from "vitest";
import { focusProgress, formatClock, minutesOn, parseSessions, remainingSeconds } from "@/modules/goals/focus";

describe("focus timer logic", () => {
  it("counts down from the end time and stops at zero", () => {
    expect(remainingSeconds(10_000, 0)).toBe(10);
    expect(remainingSeconds(10_000, 9_500)).toBe(1);
    expect(remainingSeconds(10_000, 20_000)).toBe(0);
  });
  it("turns time left into climb progress between 0 and 1", () => {
    expect(focusProgress(100, 100)).toBe(0);
    expect(focusProgress(100, 25)).toBe(0.75);
    expect(focusProgress(100, 0)).toBe(1);
    expect(focusProgress(0, 0)).toBe(1);
  });
  it("formats the clock", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(-3)).toBe("00:00");
  });
  it("adds up minutes for the day in the person's time zone", () => {
    const s = [
      { goalId: null, goalTitle: null, minutes: 25, endedAt: "2027-01-10T20:00:00Z" }, // 11 Jan, 01:30 IST
      { goalId: null, goalTitle: null, minutes: 45, endedAt: "2027-01-11T05:00:00Z" },
      { goalId: null, goalTitle: null, minutes: 15, endedAt: "2027-01-12T05:00:00Z" },
    ];
    expect(minutesOn(s, "2027-01-11", "Asia/Kolkata")).toBe(70);
    expect(minutesOn(s, "2027-01-10", "Asia/Kolkata")).toBe(0);
  });
  it("ignores bad saved data", () => {
    expect(parseSessions(null)).toEqual([]);
    expect(parseSessions("not json")).toEqual([]);
    expect(parseSessions('{"a":1}')).toEqual([]);
    expect(parseSessions('[{"minutes":-5,"endedAt":"2027-01-01T00:00:00Z"},{"minutes":25,"endedAt":"nope"},{"minutes":25,"endedAt":"2027-01-01T00:00:00Z","goalId":7}]')).toEqual([
      { goalId: null, goalTitle: null, minutes: 25, endedAt: "2027-01-01T00:00:00Z" },
    ]);
  });
});
