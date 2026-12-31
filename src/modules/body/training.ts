/** Training on the Body tab: today's muscles, the week's planned sets, gaps to fill and the next weight. Pure. */
import { CORE_LIBRARY, LIBRARY, type Exercise } from "@/modules/fitness/library";
import { MUSCLES, weeklyBand, type Muscle } from "@/modules/body/muscles";
import type { Equipment } from "@/modules/fitness/library";
import type { PlanDay, SessionKind } from "@/modules/recomp/plan";

const byId = new Map(LIBRARY.map((e) => [e.id, e]));
const zero = () => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;

/** The muscles a session works: main movers, and the ones that only help. */
export function sessionMuscles(exercises: { id: string }[] = []): { main: Muscle[]; help: Muscle[] } {
  const main = new Set<Muscle>(), help = new Set<Muscle>();
  for (const x of exercises) {
    const e = byId.get(x.id);
    if (!e) continue;
    main.add(e.muscle);
    for (const h of e.helpers) help.add(h);
  }
  for (const m of main) help.delete(m);
  return { main: [...main], help: [...help] };
}

/** Sets the plan puts on each muscle over these days (main 1 a set, helpers ½). */
export function plannedSets(days: PlanDay[]): Record<Muscle, number> {
  const out = zero();
  for (const d of days) for (const x of d.exercises ?? []) {
    const e = byId.get(x.id);
    if (!e) continue;
    out[e.muscle] += x.sets;
    for (const h of e.helpers) if (h !== e.muscle) out[h] += x.sets / 2;
  }
  return out;
}

/** Which session kinds work which muscles. */
const COVERS: Record<SessionKind, Muscle[]> = {
  upper: ["chest", "shoulders", "triceps", "biceps", "lats", "upper_back", "traps", "forearms"],
  lower: ["quads", "hamstrings", "glutes", "calves", "lower_back"],
  legs: ["quads", "hamstrings", "glutes", "calves", "lower_back"],
  push: ["chest", "shoulders", "triceps"],
  pull: ["lats", "upper_back", "biceps", "traps", "forearms"],
  full: [...MUSCLES],
};
/** Moves that fill a gap, best first (by family). */
const FILL: Partial<Record<Muscle, string[]>> = {
  hamstrings: ["rdl", "leg_curl", "hip_thrust", "bridge"], calves: ["calf"], quads: ["squat", "goblet", "lunge", "split_squat"], glutes: ["hip_thrust", "bridge", "rdl"],
  chest: ["bench", "pushup", "incline"], shoulders: ["ohp", "lateral", "pushup"], lats: ["pulldown", "pullup", "row"], upper_back: ["row", "cable_row", "face_pull"],
  biceps: ["curl", "hammer"], triceps: ["pushdown", "triceps_ext", "dip"],
};
/** The big muscles a week should reach (small ones ride along on the compound lifts). */
const BIG: Muscle[] = ["chest", "upper_back", "lats", "shoulders", "quads", "hamstrings", "glutes"];

export type Gap = { muscle: Muscle; sets: number; move: Exercise | null; day: PlanDay | null };

/**
 * Muscles still short this week (under 6 hard sets with the rest of the week's plan counted), with a move to add and
 * the next session that works that muscle. Worst first, at most three.
 */
export function weekGaps(done: Record<Muscle, number>, rest: PlanDay[], have: Set<Equipment> | null, hurts: string[] = []): Gap[] {
  const coming = plannedSets(rest);
  return [...BIG, "calves" as Muscle, "biceps" as Muscle, "triceps" as Muscle]
    .map((m) => ({ m, total: done[m] + coming[m] }))
    .filter((x) => x.total < 6)
    // Big muscles first (they carry the week), then the shortest.
    .sort((a, b) => Number(!BIG.includes(a.m)) - Number(!BIG.includes(b.m)) || a.total - b.total)
    .slice(0, 3)
    .map(({ m }) => {
      const fams = FILL[m] ?? [];
      const move = fams.flatMap((f) => CORE_LIBRARY.filter((e) => e.family === f && e.unit === "reps" && !hurts.includes(e.id) && (!have || have.has(e.equipment)))).at(0) ?? null;
      const day = rest.find((d) => d.kind === "strength" && d.session && COVERS[d.session].includes(m)) ?? null;
      return { muscle: m, sets: Math.round(done[m] * 10) / 10, move, day };
    });
}

/** The week's sets per muscle, as bands (for colour). */
export const bandOf = (sets: number) => weeklyBand(sets);

/**
 * Today's weight for a lift from last time: every set at the top of the rep range → up a step (2.5 kg, 5 kg for legs
 * over 60 kg); else the same. Null without history.
 */
export function nextWeight(reps: string, last: { weight: number; reps: number }[], lower = false): { weight: number; up: boolean } | null {
  if (!last.length) return null;
  const top = Number((reps.match(/(\d+)\s*$/) ?? reps.match(/(\d+)/))?.[1] ?? NaN);
  const best = Math.max(...last.map((s) => s.weight));
  const atBest = last.filter((s) => s.weight === best);
  if (Number.isFinite(top) && atBest.length >= 2 && atBest.every((s) => s.reps >= top)) {
    return { weight: best + (lower && best >= 60 ? 5 : 2.5), up: true };
  }
  return { weight: best, up: false };
}

/**
 * Training load against readiness, day by day: minutes trained (sets count ~3 min each) and that morning's readiness,
 * plus how readiness looks the morning after a hard day (45+ minutes) and after an easy one (enough of each to say).
 */
export function loadAndReadiness(days: string[], minutesByDay: Map<string, number>, readinessByDay: Map<string, number>) {
  const series = days.map((d) => ({ day: d, load: minutesByDay.get(d) ?? 0, ready: readinessByDay.get(d) ?? null }));
  const after = (hard: boolean) => {
    const xs = series.slice(0, -1).filter((s) => (s.load >= 45) === hard).map((s) => readinessByDay.get(series[series.indexOf(s) + 1].day) ?? null).filter((x): x is number => x !== null);
    return xs.length >= 3 ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  };
  return { series, afterHard: after(true), afterEasy: after(false) };
}
