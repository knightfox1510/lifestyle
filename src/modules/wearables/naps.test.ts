import { describe, expect, it } from "vitest";
import { clockOf, isNap } from "./health-connect";

describe("naps", () => {
  it("are short daytime sleeps", () => {
    const at = (h: number, m = 0) => Date.UTC(2027, 0, 4, h, m);
    expect(isNap(at(8, 30), at(9, 10), "14:40")).toBe(true); // 40 min ending 2:40 pm local
    expect(isNap(at(0), at(0, 40), "06:10")).toBe(false); // ends at dawn: part of the night
    expect(isNap(at(8), at(12), "17:30")).toBe(false); // four hours is not a nap
  });
  it("reads local clock time by the record's offset, else the time zone", () => {
    expect(clockOf(Date.UTC(2027, 0, 4, 9, 10), 19800, "UTC")).toBe("14:40");
    expect(clockOf(Date.UTC(2027, 0, 4, 9, 10), null, "Asia/Kolkata")).toBe("14:40");
  });
});
