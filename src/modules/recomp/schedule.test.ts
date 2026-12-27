import { describe, expect, it } from "vitest";
import { clock, daySchedule, fill } from "./schedule";

const h = (x: number, m = 0) => x * 60 + m;
const at = (items: ReturnType<typeof daySchedule>, kind: string) => items.find((x) => x.kind === kind);

describe("the day scheduled around meetings", () => {
  // Calls 9:30–12:30, 1:00–1:30, 3:00–6:00 pm.
  const busy = [{ start: h(9, 30), end: h(12, 30) }, { start: h(13), end: h(13, 30) }, { start: h(15), end: h(18) }];

  it("puts lunch in the gap between calls, not on top of one", () => {
    const s = daySchedule({ busy, now: h(7), stepsTarget: 0 });
    const lunch = at(s, "lunch")!;
    expect(lunch.at + lunch.minutes <= h(13) || lunch.at >= h(13, 30)).toBe(true);
    expect(lunch.at).toBeGreaterThanOrEqual(h(12));
  });

  it("puts an evening gym session after the last call, inside gym hours", () => {
    const s = daySchedule({ busy, now: h(7), time: "evening", workout: { title: "Gym", minutes: 45, gym: true }, gymHours: { open: h(6), close: h(21) } });
    const w = at(s, "workout")!;
    expect(w.at).toBeGreaterThanOrEqual(h(18));
    expect(w.at + w.minutes).toBeLessThanOrEqual(h(21));
    expect(fill(w.why!, w.whyVars)).toMatch(/after your 6 pm meeting/);
  });

  it("falls back to another free time when the usual one is full", () => {
    const packed = [{ start: h(17), end: h(21, 30) }];
    const w = at(daySchedule({ busy: packed, now: h(7), time: "evening", workout: { title: "Gym", minutes: 45, gym: true } }), "workout")!;
    expect(w.at).toBeLessThan(h(17));
    expect(w.why).toMatch(/full of meetings/);
  });

  it("dinner comes about 2½ hours before bed, and walks cover the steps left", () => {
    const s = daySchedule({ busy, now: h(7), bed: h(22, 30), stepsTarget: 8000, stepsNow: 2000 });
    expect(at(s, "dinner")!.at).toBeLessThanOrEqual(h(20));
    const walked = s.filter((x) => x.kind === "walk").reduce((a, x) => a + x.minutes, 0);
    expect(walked).toBeGreaterThanOrEqual(30);
    expect(fill(at(s, "steps")!.title, at(s, "steps")!.vars)).toMatch(/8,000 steps by/);
    const lastWalk = Math.max(...s.filter((x) => x.kind === "walk").map((x) => x.at + x.minutes));
    expect(at(s, "steps")!.at).toBeGreaterThanOrEqual(lastWalk);
    expect(fill(s.at(-1)!.title, s.at(-1)!.vars)).toBe("Bed by 10:30 pm");
  });

  it("keeps what's done at the time it happened and drops what's past", () => {
    const s = daySchedule({ busy: [], now: h(14), eaten: { breakfast: h(9, 10) } });
    expect(at(s, "breakfast")).toMatchObject({ at: h(9, 10), done: true });
    expect(s.every((x) => x.done || x.at + x.minutes >= h(14) || x.kind === "bed")).toBe(true);
    expect(clock(h(14, 5))).toBe("2:05 pm");
  });
});
