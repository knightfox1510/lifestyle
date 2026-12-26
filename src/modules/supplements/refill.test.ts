import { describe, expect, it } from "vitest";
import { supplementRefill } from "./meta";
import { addDays } from "@/lib/dates";

const daily = (from: string, n = 60) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe("supplement refills", () => {
  it("counts one a day for a daily supplement", () => {
    const r = supplementRefill(3, daily("2026-12-26"), "2026-12-26")!;
    expect(r.daysLeft).toBe(3);
    expect(r.orderBy).toBe("2026-12-26");
    expect(r.low).toBe(true);
    expect(r.monthSupply).toBe(30);
  });
  it("a weekly one lasts weeks", () => {
    const weekly = daily("2026-12-26").filter((_, i) => i % 7 === 0);
    const r = supplementRefill(2, weekly, "2026-12-26")!;
    expect(r.daysLeft).toBe(14);
    expect(r.monthSupply).toBe(5);
  });
  it("none without a stock count, and none when stock outlasts the window", () => {
    expect(supplementRefill(null, daily("2026-12-26"), "2026-12-26")).toBeNull();
    expect(supplementRefill(500, daily("2026-12-26"), "2026-12-26")!.daysLeft).toBeNull();
  });
});
