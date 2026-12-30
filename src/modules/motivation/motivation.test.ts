import { describe, expect, it } from "vitest";
import { LINES, VOICES } from "./lines";
import { moments, pickLine, reminderWords, remember, type Facts, type Seen } from "./pick";
import { comebacks, promiseDays, quietDays, thenAndNow, treatProgress, waistWhileSteady } from "./progress";
import { addDays } from "@/lib/dates";

const facts: Facts = { quiet: 0, doneToday: false, kind: "strength", title: "Legs", week: { done: 1, target: 3 }, lift: { ex: "Squat", kg: 40, reps: 8 }, sleepMin: 430, proteinDays: 1, weight: null, waistCm: null, milestone: null, steps: 3000 };
const opts = (today: string, seen: Seen[] = []) => ({ voice: "straight" as const, lang: "en", today, seen, sinceLabel: (d: string) => d });

describe("the lines", () => {
  it("has every voice and three languages for every moment, with the same blanks in each", () => {
    for (const [moment, voices] of Object.entries(LINES)) {
      for (const v of VOICES) {
        expect(voices[v].length, `${moment}.${v}`).toBeGreaterThan(0);
        for (const line of voices[v]) {
          const blanks = line.map((x) => [...new Set([...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(","));
          expect(new Set(blanks).size, line[0]).toBe(1);
        }
      }
    }
  });

  it("speaks alone about a quiet spell or a finished session", () => {
    expect(moments({ ...facts, quiet: 3 })).toEqual(["comeback"]);
    expect(moments({ ...facts, doneToday: true })).toEqual(["done"]);
    expect(moments({ ...facts, week: { done: 2, target: 3 } })[0]).toBe("oneLeft");
    expect(moments({ ...facts, sleepMin: 300 })).toContain("lowSleep");
  });

  it("fills in the numbers and leaves no blanks", () => {
    for (const quiet of [0, 3]) {
      for (const voice of VOICES) {
        const p = pickLine({ ...facts, quiet, sleepMin: 300, proteinDays: 4, weight: { kg: 1.8, since: "2026-11-01" }, waistCm: 1, milestone: { n: 2, target: 50 } }, { ...opts("2026-12-01"), voice });
        expect(p.text).not.toMatch(/\{|undefined|NaN/);
      }
    }
  });

  it("keeps one line a day and doesn't repeat over two weeks of the same facts", () => {
    let seen: Seen[] = [];
    const said: string[] = [];
    for (let i = 0; i < 14; i++) {
      const today = addDays("2026-12-01", i);
      const p = pickLine(facts, opts(today, seen));
      seen = remember(seen, p, today, addDays(today, -30));
      expect(pickLine(facts, opts(today, seen)).id).toBe(p.id);
      said.push(p.id);
    }
    expect(new Set(said).size).toBe(said.length);
  });

  it("changes a reminder's words from day to day, in the chosen language", () => {
    expect(reminderWords("remindWalk", "straight", "en", "2026-12-01")).not.toBe(reminderWords("remindWalk", "straight", "en", "2026-12-02"));
    expect(reminderWords("remindWalk", "funny", "hi", "2026-12-01")).toMatch(/[ऀ-ॿ]/);
  });
});

describe("the counting", () => {
  it("counts quiet days and comebacks", () => {
    expect(quietDays(["2026-12-01"], "2026-12-05")).toBe(3);
    expect(quietDays(["2026-12-04"], "2026-12-05")).toBe(0);
    expect(quietDays([], "2026-12-05")).toBe(0);
    expect(comebacks(["2026-12-01", "2026-12-02", "2026-12-06", "2026-12-07", "2026-12-10"])).toBe(2);
  });

  it("counts a promise and a treat", () => {
    expect(promiseDays("2026-12-07", ["2026-12-08"], ["2026-12-08", "2026-12-09", "2026-12-01"])).toEqual(["2026-12-08", "2026-12-09"]);
    expect(treatProgress({ goal: 120, per: 50, since: "2026-12-01" }, ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"])).toEqual({ saved: 120, goal: 120, workouts: 3 });
  });

  it("shows only what got better", () => {
    const rows = thenAndNow({ today: "2026-12-30", lifts: [{ exercise: "Squat", date: "2026-11-10", kg: 30 }, { exercise: "Squat", date: "2026-12-20", kg: 42.5 }, { exercise: "Row", date: "2026-11-10", kg: 30 }, { exercise: "Row", date: "2026-12-20", kg: 25 }], steps: [], protein: [], waist: [{ date: "2026-11-10", value: 94 }, { date: "2026-12-20", value: 90 }], weight: [] });
    expect(rows).toEqual([{ label: "Squat", from: 30, to: 42.5, unit: "kg" }, { label: "Waist", from: 94, to: 90, unit: "cm" }]);
    expect(waistWhileSteady([{ date: "2026-12-10", value: 92 }, { date: "2026-12-28", value: 91 }], [{ date: "2026-12-10", value: 80 }, { date: "2026-12-28", value: 80.1 }], "2026-12-30")).toBe(1);
  });
});
