/** Muscles and strength maths (sets per muscle, estimated 1RM, volume). The lifts come from the exercise library. Pure. */
import { LIBRARY, findExercise } from "@/modules/fitness/library";

export const MUSCLES = ["chest", "shoulders", "biceps", "triceps", "forearms", "abs", "obliques", "quads", "hamstrings", "glutes", "calves", "lats", "upper_back", "lower_back", "traps"] as const;
export type Muscle = (typeof MUSCLES)[number];
export const isMuscle = (x: unknown): x is Muscle => typeof x === "string" && (MUSCLES as readonly string[]).includes(x);

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: "Chest", shoulders: "Shoulders", biceps: "Biceps", triceps: "Triceps", forearms: "Forearms", abs: "Abs", obliques: "Obliques",
  quads: "Quads", hamstrings: "Hamstrings", glutes: "Glutes", calves: "Calves", lats: "Lats", upper_back: "Upper back", lower_back: "Lower back", traps: "Traps",
};

/** Every lift in the exercise library (sets of reps): the main muscle and the ones that help (counted as half a set). */
export const EXERCISES: { name: string; muscle: Muscle; helpers: Muscle[] }[] = LIBRARY.filter((e) => e.unit === "reps").map((e) => ({ name: e.name, muscle: e.muscle, helpers: e.helpers }));
/** The lift for a typed or logged name: the library's name or any alias (OHP, RDL, Pushup…). */
export const exerciseInfo = (name: string) => {
  const e = findExercise(name);
  return e ? { name: e.name, muscle: e.muscle, helpers: e.helpers } : null;
};

export type StrengthSet = { performed_on: string; exercise: string; muscle: Muscle; weight_kg: number | null; reps: number };

/** Hard sets per muscle since `from` (inclusive): the main muscle counts 1, helpers count ½. */
export function setsByMuscle(sets: StrengthSet[], from: string): Record<Muscle, number> {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const s of sets) {
    if (s.performed_on < from) continue;
    out[s.muscle] += 1;
    for (const h of exerciseInfo(s.exercise)?.helpers ?? []) if (h !== s.muscle) out[h] += 0.5;
  }
  return out;
}

/**
 * How well a muscle is trained for growth, from weekly hard sets: under 4 is "low",
 * 10 to 20 is the usual sweet spot for building muscle, over 20 is "high".
 */
export function weeklyBand(perWeek: number): "none" | "low" | "some" | "good" | "high" {
  if (perWeek <= 0) return "none";
  if (perWeek < 4) return "low";
  if (perWeek < 10) return "some";
  if (perWeek <= 20) return "good";
  return "high";
}

/** Estimated one-rep max (Epley). A single is itself; above 12 reps the estimate is too loose, so it isn't used. */
export function e1rm(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || reps < 1 || reps > 12) return null;
  return reps === 1 ? weightKg : Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/** Each exercise's best estimated 1RM per week (weeks start on `weekOf`), newest last, plus the latest top set. */
export function topLifts(sets: StrengthSet[], weekOf: (date: string) => string, limit = 4) {
  const by = new Map<string, { name: string; weeks: Map<string, number>; last: StrengthSet; count: number }>();
  for (const s of [...sets].sort((a, b) => a.performed_on.localeCompare(b.performed_on))) {
    const est = s.weight_kg !== null ? e1rm(Number(s.weight_kg), s.reps) : null;
    const key = s.exercise.trim().toLowerCase();
    const row = by.get(key) ?? { name: s.exercise.trim(), weeks: new Map<string, number>(), last: s, count: 0 };
    row.count += 1;
    row.last = s;
    if (est !== null) {
      const w = weekOf(s.performed_on);
      row.weeks.set(w, Math.max(row.weeks.get(w) ?? 0, est));
    }
    by.set(key, row);
  }
  return [...by.values()]
    .filter((r) => r.weeks.size)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((r) => {
      const trend = [...r.weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
      return { name: r.name, best: Math.max(...trend), latest: trend.at(-1)!, trend, last: r.last };
    });
}

/** Total kilos moved (weight × reps) per week, oldest first. */
export function weeklyVolume(sets: StrengthSet[], weeks: string[], weekOf: (date: string) => string): number[] {
  return weeks.map((w) => Math.round(sets.filter((s) => weekOf(s.performed_on) === w).reduce((a, s) => a + Number(s.weight_kg ?? 0) * s.reps, 0)));
}
