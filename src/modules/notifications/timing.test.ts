import { describe, expect, it } from "vitest";

describe("usualCloseNudge", () => {
  it("learns 20 minutes before your usual close, once there are 5", async () => {
    const { usualCloseNudge } = await import("./timing");
    expect(usualCloseNudge([22 * 60, 22 * 60 + 10, 22 * 60 + 20, 21 * 60 + 50, 22 * 60 + 5])).toBe(22 * 60 - 15);
    expect(usualCloseNudge([22 * 60, 22 * 60])).toBeNull();
  });
  it("stays in the evening and ignores daytime closes", async () => {
    const { usualCloseNudge } = await import("./timing");
    expect(usualCloseNudge([17 * 60, 16 * 60, 18 * 60, 18 * 60, 18 * 60, 18 * 60, 18 * 60])).toBe(18 * 60);
    expect(usualCloseNudge([10 * 60, 10 * 60, 10 * 60, 10 * 60, 10 * 60])).toBeNull();
  });
});
