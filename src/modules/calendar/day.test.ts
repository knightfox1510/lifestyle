import { describe, expect, it } from "vitest";
import { freeBlocks } from "./day";

describe("free time follows the timeline's window", () => {
  it("counts the evening too on 24h", () => {
    const busy = [{ start: 9 * 60, end: 10 * 60 }];
    const day = freeBlocks(busy, 8 * 60, 20 * 60).reduce((a, b) => a + b.end - b.start, 0);
    const full = freeBlocks(busy, 8 * 60, 24 * 60).reduce((a, b) => a + b.end - b.start, 0);
    expect([day, full]).toEqual([11 * 60, 15 * 60]);
  });
});
