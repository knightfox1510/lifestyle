import { describe, expect, it } from "vitest";
import { bmrOf, dayWithMode, planTargets, planWeek, stepsForWeek, strengthDays, type Person, type Setup, swapDay } from "./plan";

const man: Person = { sex: "male", age: 34, heightCm: 172, weightKg: 82.1, targetKg: 65, avgSteps: 5800 };
const setup: Setup = { goal: "lose", pace: 0.5, where: ["gym"], equipment: [], days: 4, minutes: 45, activities: ["walking", "badminton"], limits: [] };

describe("recomp targets", () => {
  it("works out burn, a 0.5 kg/week gap, protein and steps from the person's own numbers", () => {
    const t = planTargets(man, setup);
    expect(bmrOf(man)).toBe(1731);
    expect(t.maintenance).toBeGreaterThan(2300);
    expect(t.maintenance).toBeLessThan(2700);
    expect(t.maintenance - t.kcal).toBeGreaterThanOrEqual(500);
    expect(t.maintenance - t.kcal).toBeLessThanOrEqual(600);
    expect(t.kcal % 50).toBe(0);
    expect(t.protein).toBeGreaterThanOrEqual(120);
    expect(t.protein).toBeLessThanOrEqual(140);
    expect(t.steps).toBe(9000);
    expect([t.paceKg, t.weeks, t.blockTargetKg]).toEqual([0.5, 12, 76.1]);
  });
  it("never goes below the safe floor, and slows the pace instead", () => {
    const small: Person = { sex: "female", age: 50, heightCm: 150, weightKg: 55, targetKg: 48, avgSteps: 3000 };
    const t = planTargets(small, { ...setup, pace: 0.75, days: 2, minutes: 30, activities: [] });
    expect(t.kcal).toBeGreaterThanOrEqual(t.floor);
    expect(t.kcal).toBeGreaterThanOrEqual(1200);
    expect(t.paceKg).toBeLessThan(0.55);
    expect(t.notes.join(" ")).toMatch(/capped|least that's safe/);
  });
  it("caps the pace at 1% of body weight a week", () => {
    const t = planTargets({ ...man, weightKg: 60, targetKg: 52 }, { ...setup, pace: 0.75 });
    expect(t.paceKg).toBeLessThanOrEqual(0.6);
  });
  it("gaining adds a small surplus; recomp is gentle", () => {
    expect(planTargets(man, { ...setup, goal: "gain" }).kcal).toBeGreaterThan(planTargets(man, setup).maintenance);
    expect(planTargets(man, { ...setup, goal: "recomp", pace: 0.75 }).paceKg).toBe(0.25);
  });
  it("raises steps gradually from today's average", () => {
    const t = planTargets(man, setup);
    expect([1, 2, 3, 6].map((w) => stepsForWeek(t, w))).toEqual([6300, 7100, 7900, 9000]);
  });
});

describe("recomp week", () => {
  it("4 gym days as upper/lower, an enjoyed sport, walks and one rest day", () => {
    const w = planWeek(setup);
    expect(w.map((d) => d.kind)).toEqual(["strength", "strength", "walk", "strength", "strength", "activity", "rest"]);
    expect(w[0].title).toBe("Gym · Upper body");
    expect(w[5].title).toBe("Badminton");
    expect(w[0].exercises).toHaveLength(5);
    // The second upper day isn't a copy of the first.
    expect(w[3].exercises!.map((e) => e.name)).not.toEqual(w[0].exercises!.map((e) => e.name));
  });
  it("at home uses only what's there, and works around a sore knee", () => {
    const w = planWeek({ ...setup, where: ["home"], equipment: ["dumbbell", "band"], days: 3, limits: ["knee"] });
    const names = w.flatMap((d) => d.exercises ?? []).map((e) => e.name);
    expect(names.length).toBeGreaterThan(6);
    expect(names.join(",")).not.toMatch(/Barbell|Machine|Cable|Smith/);
    expect(names.join(",")).not.toMatch(/[Ss]quat|[Ll]unge/);
  });
});

describe("real-life days", () => {
  const t = planTargets(man, setup);
  const monday = planWeek(setup)[0];
  it("unwell: rest, no step goal, eat near maintenance", () => {
    const d = dayWithMode(t, monday, "unwell");
    expect([d.workout.kind, d.steps]).toEqual(["rest", 0]);
    expect(d.kcal).toBe(t.maintenance - 200);
  });
  it("party allows a little more; travel swaps in a 20-minute room workout; short on time keeps 3 moves", () => {
    expect(dayWithMode(t, monday, "party").kcal).toBe(t.kcal + 400);
    const easy = dayWithMode(t, monday, "easy");
    expect(easy.workout.kind).toBe("walk");
    expect(easy.kcal).toBe(t.kcal);
    const travel = dayWithMode(t, monday, "travel").workout;
    // The hotel session keeps your limits and what hurts.
    const careful = dayWithMode(t, monday, "travel", 1, { hurts: travel.exercises!.map((x) => x.id) }).workout;
    expect(careful.exercises!.some((x) => travel.exercises!.some((y) => y.id === x.id))).toBe(false);
    expect([travel.minutes, travel.exercises!.every((e) => !/Barbell|Machine|Dumbbell/.test(e.name))]).toEqual([20, true]);
    expect(dayWithMode(t, monday, "short_on_time").workout.exercises).toHaveLength(3);
  });
  it("missed workout: moved to tomorrow, more steps today", () => {
    const d = dayWithMode(t, monday, "missed_workout");
    expect(d.workout.title).toMatch(/moved to tomorrow/);
    expect(d.steps).toBe(stepsForWeek(t, 1) + 2000);
  });
});

describe("which days you train", () => {
  const base = { goal: "lose", pace: 0.5, where: ["gym"], equipment: [], days: 4, minutes: 45, activities: ["walking"], limits: [] } as Setup;
  it("uses the days you pick", () => {
    expect(strengthDays({ ...base, trainDays: [1, 3, 5] })).toEqual([1, 3, 5]);
    const w = planWeek({ ...base, trainDays: [1, 3, 5] });
    expect(w.filter((d) => d.kind === "strength").map((d) => d.dow)).toEqual([1, 3, 5]);
  });
  it("keeps gym sessions off days the gym is closed", () => {
    const d = strengthDays({ ...base, closedDays: [0] }); // usual 4-day split starts on Monday
    expect(d).not.toContain(0);
    expect(d).toHaveLength(4);
    expect(strengthDays({ ...base, trainDays: [0, 2, 4], closedDays: [0] })).toEqual([2, 4]);
    // Training at home as well: a closed gym doesn't matter.
    expect(strengthDays({ ...base, where: ["gym", "home"], closedDays: [0] })).toContain(0);
  });
});

describe("doing something else on one day", () => {
  const day = { dow: 2, kind: "walk" as const, title: "Brisk walk", minutes: 30, circuits: ["a"] };
  const setup = { where: ["gym" as const], equipment: [], limits: [], hurts: [], minutes: 45 } as unknown as Parameters<typeof swapDay>[2];
  it("builds another session with exercises, keeping the weekday's cardio", () => {
    const d = swapDay(day, { type: "session", session: "pull" }, setup);
    expect(d).toMatchObject({ kind: "strength", title: "Gym · Pull (back, biceps)", circuits: ["a"] });
    expect(d.exercises!.length).toBeGreaterThan(2);
  });
  it("starts your own workout empty, and marks a cardio day", () => {
    expect(swapDay(day, { type: "own" }, setup)).toMatchObject({ kind: "strength", title: "Own workout", exercises: [] });
    expect(swapDay(day, { type: "cardio" }, setup)).toMatchObject({ kind: "activity", cardioOnly: true });
    expect(swapDay(day, { type: "rest" }, setup)).toMatchObject({ kind: "rest", minutes: 0 });
  });
});
