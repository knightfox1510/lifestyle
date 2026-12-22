import { describe, expect, it } from "vitest";
import { along, camps, climbAt, newlyReached } from "./climb";

describe("the goal as a climb", () => {
  it("measures how far up, for losing and for gaining", () => {
    expect(climbAt(82, 76, 79)).toBe(0.5);
    expect(climbAt(82, 76, 84)).toBe(0);
    expect(climbAt(82, 76, 75)).toBe(1);
    expect(climbAt(60, 66, 63)).toBe(0.5);
  });

  it("uses your milestones as camps, or quarters when you have none", () => {
    expect(camps(82, 76, 79.5, [80, 78, 90]).map((c) => [c.kg, c.reached])).toEqual([[80, true], [78, false]]);
    expect(camps(82, 76, 82, []).map((c) => c.kg)).toEqual([80.5, 79, 77.5]);
  });

  it("walks along a path by length", () => {
    expect(along([[0, 0], [10, 0], [10, 10]], 0.5)).toEqual([10, 0]);
    expect(along([[0, 0], [10, 0], [10, 10]], 0.75)).toEqual([10, 5]);
    expect(along([[0, 0], [10, 0]], 2)).toEqual([10, 0]);
  });

  it("celebrates each camp once, and not on the first look", () => {
    expect(newlyReached([80, 78], null)).toEqual([]);
    expect(newlyReached([80, 78], [80])).toEqual([78]);
  });
});
