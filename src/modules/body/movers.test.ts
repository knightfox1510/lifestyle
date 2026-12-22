import { describe, expect, it } from "vitest";
import { movers, weeks, type Daily } from "./movers";
import { addDays } from "@/lib/dates";

// 13 weeks back from Monday 2026-12-21, alternating: good sleep and lifting vs short sleep and none.
function history(): Daily[] {
  const out: Daily[] = [];
  let w = 84;
  for (let k = 13; k >= 1; k--) {
    const start = addDays("2026-12-21", -7 * k);
    const good = k % 2 === 1;
    // A good week's average sits 0.6 kg below the week before; a poor week's creeps up 0.1.
    w += good ? -0.6 : 0.1;
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      out.push({ date, weight: Math.round(w * 100) / 100, sleepMin: good ? 460 : 360, steps: 7000, lifted: good && d % 2 === 0, protein: 120, kcal: 2000 });
    }
  }
  return out;
}

describe("what moves your weight", () => {
  const ws = weeks(history(), "2026-12-22", 12, 110);
  it("builds weekly changes from your own days", () => {
    expect(ws.length).toBeGreaterThanOrEqual(10);
    expect(ws.every((w) => w.sleep !== null && w.liftDays >= 0)).toBe(true);
  });
  it("finds sleep and lifting going with fat loss, and ignores what didn't change", () => {
    const m = movers(ws);
    const f = m.map((x) => x.factor);
    expect(f).toContain("sleep");
    expect(f).toContain("lifting");
    expect(f).not.toContain("steps"); // the same every week
    const sleep = m.find((x) => x.factor === "sleep")!;
    expect(sleep.helps).toBe(true);
    expect(sleep.better).toBeLessThan(sleep.worse);
    expect(sleep.split).toMatch(/sleep/);
  });
  it("needs enough weeks", () => {
    expect(movers(ws.slice(0, 4))).toEqual([]);
  });
});
