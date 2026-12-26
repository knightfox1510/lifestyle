import { describe, expect, it } from "vitest";
import { dayRange } from "./day-range";

describe("Today's day timeline range", () => {
  it("is 8 to 20 when everything fits", () => {
    expect(dayRange("day", [9 * 60, 14 * 60])).toEqual({ from: 480, to: 1200, ticks: [8, 10, 12, 14, 16, 18, 20] });
  });
  it("widens to whole even hours for an early dose or a late meeting", () => {
    const r = dayRange("day", [7 * 60, 22 * 60 + 30]);
    expect([r.from / 60, r.to / 60]).toEqual([6, 24]);
    expect(r.ticks).toEqual([6, 10, 14, 18, 22, 24]);
  });
  it("shows the whole day on 24 hours", () => {
    expect(dayRange("full", [])).toEqual({ from: 0, to: 1440, ticks: [0, 4, 8, 12, 16, 20, 24] });
  });
  it("ignores times outside the day (a meeting running past midnight is cut at 24)", () => {
    expect(dayRange("day", [-30, 2000]).to).toBe(1200);
  });
});
