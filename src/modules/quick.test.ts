import { describe, expect, it } from "vitest";
import { rankTiles, recordUse } from "./quick";

describe("quick add order", () => {
  it("keeps the default order for a new person", () => {
    expect(rankTiles(["water", "food", "weight"], {}, 9)).toEqual(["water", "food", "weight"]);
  });
  it("puts what you use around this hour first", () => {
    let u = {};
    for (let i = 0; i < 5; i++) u = recordUse(u, "weight", 7);
    for (let i = 0; i < 6; i++) u = recordUse(u, "check", 21);
    expect(rankTiles(["water", "check", "weight"], u, 8)[0]).toBe("weight");
    expect(rankTiles(["water", "check", "weight"], u, 22)[0]).toBe("check");
    // Midnight wraps round: 23:00 is near 01:00.
    expect(rankTiles(["water", "check"], recordUse({}, "check", 23), 1)[0]).toBe("check");
  });
});
