import { describe, expect, it } from "vitest";
import { clock, daySchedule, fill, mealOver } from "./schedule";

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

  it("keeps a meal you haven't logged until the next one is due", () => {
    const late = daySchedule({ busy: [], now: h(11) });
    expect(at(late, "breakfast")).toMatchObject({ late: true, why: "not logged yet" });
    expect(at(daySchedule({ busy: [], now: h(13, 5) }), "breakfast")).toBeUndefined();
    // No walk is planned after a breakfast that may not have happened.
    expect(daySchedule({ busy: [], now: h(11), stepsTarget: 8000 }).filter((x) => x.why?.startsWith("after breakfast"))).toEqual([]);
    expect(mealOver("breakfast", h(12, 59))).toBe(false);
    expect(mealOver("lunch", h(17))).toBe(true);
    expect(mealOver("dinner", h(23, 30))).toBe(false);
  });

  it("keeps what's done at the time it happened and drops what's past", () => {
    const s = daySchedule({ busy: [], now: h(14), eaten: { breakfast: h(9, 10) } });
    expect(at(s, "breakfast")).toMatchObject({ at: h(9, 10), done: true });
    expect(s.every((x) => x.done || x.at + x.minutes >= h(14) || x.kind === "bed")).toBe(true);
    expect(clock(h(14, 5))).toBe("2:05 pm");
  });

  it("a bedtime after midnight ends the day, so dinner and walks stay", () => {
    const s = daySchedule({ busy: [], now: h(1), bed: h(1, 30), stepsTarget: 5800, stepsNow: 0 });
    expect(s.at(-1)).toMatchObject({ kind: "bed", at: h(25, 30) });
    expect(at(s, "dinner")!.at).toBeGreaterThanOrEqual(h(19));
    expect(s.filter((x) => x.kind === "walk").reduce((a, x) => a + x.minutes, 0)).toBeGreaterThanOrEqual(55);
    expect(s.filter((x) => x.kind === "walk").every((x) => x.at >= h(7) && x.at <= h(22))).toBe(true);
    expect(fill(at(s, "steps")!.title, at(s, "steps")!.vars)).toMatch(/^5,800 steps by/);
  });

  it("shows meetings at their times, keeps walks off them and counts a walk day toward the steps", () => {
    const meetings = [{ start: h(11), end: h(12) }];
    const s = daySchedule({ busy: meetings, meetings, now: h(7), stepsTarget: 3000, workout: { title: "Brisk walk", minutes: 30, gym: false, walk: true } });
    expect(at(s, "meeting")).toMatchObject({ at: h(11), minutes: 60 });
    expect(s.filter((x) => x.kind === "walk")).toHaveLength(1); // the plan's 30-minute walk covers 3,000
    expect(s.filter((x) => x.kind === "walk").every((x) => x.at + x.minutes <= h(11) || x.at >= h(12))).toBe(true);
  });

  it("shows meetings at the same time once, and says when the usual time has simply passed", () => {
    const meetings = [1, 2, 3].map(() => ({ start: h(21, 30), end: h(22, 30) }));
    const s = daySchedule({ busy: meetings, meetings, now: h(11, 40), time: "morning", workout: { title: "Brisk walk", minutes: 30, gym: false, walk: true } });
    expect(s.filter((x) => x.kind === "meeting")).toMatchObject([{ title: "{n} meetings", vars: { n: 3 } }]);
    expect(s.find((x) => x.title === "Brisk walk")!.why).toBe("your usual time has passed");
  });
});
