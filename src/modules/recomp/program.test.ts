import { describe, expect, it } from "vitest";
import { planWeek, type Setup } from "@/modules/recomp/plan";
import { editDay, hasEdits, keepEdits, repChoices } from "@/modules/recomp/program";

const setup: Setup = { goal: "lose", pace: 0.5, where: ["gym"], equipment: [], days: 3, minutes: 45, activities: [], limits: [] };
const week = planWeek(setup); // Monday, Wednesday, Friday
const bench = [{ id: week[0].exercises![0].id, sets: 4, reps: "5" }];

describe("editing the program", () => {
  it("changes sets and reps; saving unchanged doesn't count as an edit", () => {
    const d = editDay(week[0], bench, setup);
    expect(d).toMatchObject({ kind: "strength", edited: true, exercises: [{ sets: 4, reps: "5" }] });
    expect(editDay(week[0], week[0].exercises!, setup)).toBe(week[0]);
  });
  it("adding to a walk day makes it a training day; emptying a training day makes it rest", () => {
    expect(editDay(week[1], bench, setup)).toMatchObject({ kind: "strength", title: "Gym session", minutes: 45, edited: true });
    expect(editDay(week[0], [], setup)).toMatchObject({ kind: "rest", edited: true });
  });
  it("keeps edits and cardio routines when the plan is remade", () => {
    const mine = week.map((d, i) => (i === 0 ? editDay(d, bench, setup) : i === 1 ? { ...d, circuits: ["r1"] } : d));
    expect(hasEdits(mine)).toBe(true);
    const same = keepEdits(mine, planWeek({ ...setup, minutes: 30 }));
    expect(same[0].exercises).toEqual(mine[0].exercises);
    expect(same[1].circuits).toEqual(["r1"]);
    // Training days moved off Monday: the edited session follows to the new day of the same kind.
    const moved = keepEdits(mine, planWeek({ ...setup, trainDays: [1, 3, 5] }));
    expect(moved[0].edited).toBeUndefined();
    expect(moved.find((d) => d.edited)?.exercises).toEqual(mine[0].exercises);
  });
  it("offers holds in seconds, and keeps an unusual current value", () => {
    expect(repChoices("Plank", "30–45 s")).toContain("45–60 s");
    expect(repChoices("Bench press", "7")[0]).toBe("7");
  });
});
