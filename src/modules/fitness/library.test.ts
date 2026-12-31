import { describe, expect, it } from "vitest";
import { MUSCLES } from "@/modules/body/muscles";
import { CORE_LIBRARY, FAMILY_BY_ID, LIBRARY, alternativesFor, findExercise, searchLibrary, variationsOf } from "@/modules/fitness/library";
import { POSES } from "@/components/fitness/figure-poses";
import { exerciseHistory, muscleRecency, sessionLabel } from "@/modules/fitness/recency";

describe("the exercise library", () => {
  it("is big, with unique ids, real muscles, families and figures for every move", () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(200);
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    for (const e of LIBRARY) {
      expect(MUSCLES).toContain(e.muscle);
      for (const h of e.helpers) expect(MUSCLES).toContain(h);
      expect(FAMILY_BY_ID.has(e.family)).toBe(true);
      expect(POSES[e.pose], e.name).toBeTruthy();
    }
  });
  it("has a move for every 3D demonstration, and plans keep to the everyday ones", () => {
    expect(findExercise("Bodyweight calf raise")?.muscle).toBe("calves");
    expect(CORE_LIBRARY.length).toBeLessThan(300);
    expect(CORE_LIBRARY.some((e) => e.equipment === "suspension")).toBe(false);
    expect(LIBRARY.length).toBeGreaterThan(700);
  });
  it("still knows every lift people logged before, with the same muscle", () => {
    // The 37 lifts the app knew before the library, with the muscle their sets were counted under.
    const OLD: [string, string][] = [["Back squat", "quads"], ["Front squat", "quads"], ["Goblet squat", "quads"], ["Leg press", "quads"], ["Lunge", "quads"], ["Bulgarian split squat", "quads"], ["Leg extension", "quads"], ["Deadlift", "hamstrings"], ["Romanian deadlift", "hamstrings"], ["Leg curl", "hamstrings"], ["Hip thrust", "glutes"], ["Glute bridge", "glutes"], ["Calf raise", "calves"], ["Bench press", "chest"], ["Incline dumbbell press", "chest"], ["Push-up", "chest"], ["Chest fly", "chest"], ["Dip", "triceps"], ["Overhead press", "shoulders"], ["Lateral raise", "shoulders"], ["Face pull", "shoulders"], ["Pull-up", "lats"], ["Lat pulldown", "lats"], ["Barbell row", "upper_back"], ["Seated cable row", "upper_back"], ["Dumbbell row", "lats"], ["Shrug", "traps"], ["Back extension", "lower_back"], ["Bicep curl", "biceps"], ["Hammer curl", "biceps"], ["Tricep pushdown", "triceps"], ["Skull crusher", "triceps"], ["Plank", "abs"], ["Hanging leg raise", "abs"], ["Cable crunch", "abs"], ["Russian twist", "obliques"], ["Farmer carry", "forearms"]];
    for (const [name, muscle] of OLD) expect(findExercise(name)?.muscle, name).toBe(muscle);
  });
  it("finds by alias, case and punctuation", () => {
    expect(findExercise("ohp")?.name).toBe("Overhead press");
    expect(findExercise("surya namaskar")?.name).toBe("Sun salutation");
    expect(findExercise("RDL")?.name).toBe("Romanian deadlift");
    expect(findExercise("pushup")?.name).toBe("Push-up");
  });
  it("groups variations and offers alternatives with what you have", () => {
    const bench = findExercise("Bench press")!;
    expect(variationsOf(bench).map((e) => e.name)).toEqual(expect.arrayContaining(["Bench press", "Dumbbell bench press", "Machine chest press"]));
    const alts = alternativesFor(bench, ["dumbbell", "bodyweight"]);
    expect(alts[0].name).toBe("Dumbbell bench press");
    expect(alts.every((a) => ["dumbbell", "bodyweight"].includes(a.equipment))).toBe(true);
  });
  it("searches and filters", () => {
    expect(searchLibrary("curl", { setting: "home" }).every((e) => e.settings.includes("home"))).toBe(true);
    expect(searchLibrary("", { muscle: "chest" })[0].muscle).toBe("chest");
    expect(searchLibrary("", { setting: "yoga" }).every((e) => e.unit === "time")).toBe(true);
  });
});

describe("muscle recency", () => {
  const sets = [
    { performed_on: "2026-12-24", exercise: "Bench press", muscle: "chest" as const, weight_kg: 60, reps: 8 },
    { performed_on: "2026-12-24", exercise: "Bench press", muscle: "chest" as const, weight_kg: 60, reps: 8 },
    { performed_on: "2026-12-24", exercise: "Bench press", muscle: "chest" as const, weight_kg: 60, reps: 7 },
    { performed_on: "2026-12-21", exercise: "Back squat", muscle: "quads" as const, weight_kg: 80, reps: 5 },
    { performed_on: "2026-12-10", exercise: "Pull-up", muscle: "lats" as const, weight_kg: null, reps: 8 },
  ];
  const r = muscleRecency(sets, "2026-12-24");
  it("marks a muscle trained hard today as recovering, with its sets", () => {
    expect(r.chest).toMatchObject({ last: "2026-12-24", daysAgo: 0, week: 3, status: "recovering" });
    expect(r.triceps.week).toBe(1.5);
  });
  it("ready after a few days, due after a week, never when never", () => {
    expect(r.quads).toMatchObject({ daysAgo: 3, status: "ready" });
    expect(r.lats).toMatchObject({ daysAgo: 14, status: "due", week: 0 });
    expect(r.calves.status).toBe("never");
  });
  it("an exercise's last session and best, aliases included", () => {
    const h = exerciseHistory(sets, "Barbell bench press")!;
    expect(h.lastDate).toBe("2026-12-24");
    expect(sessionLabel(h.lastSets)).toBe("60 kg × 8, 8, 7");
    expect(h.bestWeight).toBe(60);
    expect(exerciseHistory(sets, "Deadlift")).toBeNull();
    expect(sessionLabel(Array.from({ length: 8 }, () => ({ weight_kg: 50, reps: 8 })))).toBe("50 kg × 8, 8, 8, 8, 8 +3");
  });
});

describe("exercise pictures", () => {
  it("every exercise has a rendered picture, and the files are there", async () => {
    const { EXERCISE_FRAMES } = await import("@/components/fitness/exercise-images");
    const fs = await import("node:fs");
    for (const e of LIBRARY) {
      const n = EXERCISE_FRAMES[e.id];
      expect(n, e.name).toBeGreaterThanOrEqual(1);
      for (let f = 0; f < n; f++) expect(fs.existsSync(`public/exercises/${e.id}-${f}.webp`), `${e.id}-${f}`).toBe(true);
    }
  });
});
