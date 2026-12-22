/** Personal bests in the gym: by estimated one-rep max, per exercise. Pure. */
import { e1rm, type Muscle } from "./muscles";

export type LiftRow = { performed_on: string; exercise: string; muscle: Muscle; weight_kg: number | null; reps: number };

/** A set that beat every earlier set of the same exercise (the very first set is a baseline, not a record). */
export type PrEvent = { exercise: string; muscle: Muscle; date: string; e1rm: number; weight: number; reps: number; previous: number };

const key = (name: string) => name.trim().toLowerCase();

/** Every record, oldest first. Sets on the same day are compared in the order given. */
export function prEvents(sets: LiftRow[]): PrEvent[] {
  const best = new Map<string, number>();
  const out: PrEvent[] = [];
  for (const s of [...sets].sort((a, b) => a.performed_on.localeCompare(b.performed_on))) {
    const est = s.weight_kg !== null ? e1rm(Number(s.weight_kg), s.reps) : null;
    if (est === null) continue;
    const k = key(s.exercise);
    const prev = best.get(k);
    if (prev === undefined || est > prev) {
      best.set(k, est);
      if (prev !== undefined) out.push({ exercise: s.exercise.trim(), muscle: s.muscle, date: s.performed_on, e1rm: est, weight: Number(s.weight_kg), reps: s.reps, previous: prev });
    }
  }
  return out;
}

export type PersonalBest = { exercise: string; muscle: Muscle; e1rm: number; weight: number; reps: number; date: string; records: number };

/** Each exercise's best set ever, the heaviest first, with how many times it was beaten on the way. */
export function personalBests(sets: LiftRow[]): PersonalBest[] {
  const top = new Map<string, PersonalBest>();
  for (const s of [...sets].sort((a, b) => a.performed_on.localeCompare(b.performed_on))) {
    const est = s.weight_kg !== null ? e1rm(Number(s.weight_kg), s.reps) : null;
    if (est === null) continue;
    const k = key(s.exercise);
    const cur = top.get(k);
    if (!cur || est > cur.e1rm) top.set(k, { exercise: s.exercise.trim(), muscle: s.muscle, e1rm: est, weight: Number(s.weight_kg), reps: s.reps, date: s.performed_on, records: cur ? cur.records + 1 : 0 });
  }
  return [...top.values()].sort((a, b) => b.e1rm - a.e1rm);
}

/** Is this set a new record, given the best before it? Needs an earlier best: a first-ever set isn't a "record". */
export function isNewRecord(previousBest: number | null, weightKg: number | null, reps: number): number | null {
  const est = weightKg !== null ? e1rm(weightKg, reps) : null;
  return est !== null && previousBest !== null && est > previousBest ? est : null;
}

/** Muscles with a record since `from` (inclusive): they glow on the body map. */
export function recordMuscles(events: PrEvent[], from: string): Muscle[] {
  return [...new Set(events.filter((e) => e.date >= from).map((e) => e.muscle))];
}
