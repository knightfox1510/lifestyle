import { describe, expect, it } from "vitest";
import { isNewRecord, personalBests, prEvents, recordMuscles, type LiftRow } from "./records";

const s = (performed_on: string, exercise: string, weight_kg: number | null, reps: number, muscle: LiftRow["muscle"] = "chest"): LiftRow => ({ performed_on, exercise, muscle, weight_kg, reps });

describe("personal bests", () => {
  const sets = [
    s("2026-11-02", "Bench press", 60, 5),
    s("2026-11-02", "Bench press", 60, 5),
    s("2026-11-09", "bench press ", 62.5, 5),
    s("2026-11-16", "Bench press", 60, 8),
    s("2026-11-16", "Back squat", 80, 5, "quads"),
    s("2026-11-23", "Back squat", 85, 5, "quads"),
    s("2026-11-23", "Pull-up", null, 8, "lats"),
    s("2026-11-30", "Bench press", 60, 20),
  ];

  it("records only sets that beat an earlier best, ignoring case, body weight and very high reps", () => {
    const ev = prEvents(sets);
    expect(ev.map((e) => `${e.exercise} ${e.date} ${e.e1rm}`)).toEqual(["bench press 2026-11-09 72.9", "Bench press 2026-11-16 76", "Back squat 2026-11-23 99.2"]);
    expect(ev[0].previous).toBe(70);
  });

  it("lists each exercise's best set, heaviest first, with how often it was beaten", () => {
    const pb = personalBests(sets);
    expect(pb.map((p) => [p.exercise, p.e1rm, p.records])).toEqual([["Back squat", 99.2, 1], ["Bench press", 76, 2]]);
  });

  it("knows a new record when it sees one, but not a first-ever set", () => {
    expect(isNewRecord(76, 70, 5)).toBe(81.7);
    expect(isNewRecord(76, 60, 5)).toBeNull();
    expect(isNewRecord(null, 100, 5)).toBeNull();
    expect(isNewRecord(76, null, 5)).toBeNull();
  });

  it("lights up the muscles with a recent record", () => {
    expect(recordMuscles(prEvents(sets), "2026-11-20")).toEqual(["quads"]);
  });
});
