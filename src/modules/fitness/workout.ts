/**
 * The workout screen's numbers: what to lift today from last time (with the reason), when a lift has stalled,
 * warm-up sets, how to load the bar, and rounding to the weights your gym has. Pure.
 */
import type { Equipment } from "@/modules/fitness/library";

export type LiftSet = { weight: number | null; reps: number };
/** One past session of a lift, newest first in a history. */
export type LiftDay = { day: string; sets: LiftSet[] };
export type Gym = { barKg: number; plateKg: number; dumbbellKg: number };
export const DEFAULT_GYM: Gym = { barKg: 20, plateKg: 1.25, dumbbellKg: 2.5 };

const BARBELL: Equipment[] = ["barbell", "smith", "ez_bar", "trap_bar"];
export const usesPlates = (e: Equipment) => BARBELL.includes(e);
export const usesWeight = (e: Equipment) => !["bodyweight", "band", "bar", "mat", "cardio", "bench", "ball", "rope", "suspension"].includes(e);

/** Held one in each hand, or on its own: the weight to enter is that of one of them. */
export const weightNote = (e: Equipment | null | undefined) => (e === "dumbbell" ? "Enter the weight of one dumbbell, not both added together." : e === "kettlebell" ? "Enter the weight of one kettlebell, not both added together." : null);

/** The smallest change in weight this equipment can make. */
export function stepFor(e: Equipment, gym: Gym): number {
  if (usesPlates(e)) return gym.plateKg * 2;
  if (e === "dumbbell" || e === "kettlebell") return gym.dumbbellKg;
  return 2.5;
}

/** Round to a weight that can actually be loaded (never under the empty bar for barbell lifts). */
export function roundToGym(kg: number, e: Equipment, gym: Gym): number {
  if (kg <= 0) return 0;
  const step = stepFor(e, gym);
  const base = e === "barbell" || e === "smith" ? gym.barKg : 0;
  const out = base + Math.round((kg - base) / step) * step;
  return Math.round(Math.max(base || step, out) * 100) / 100;
}

/** "8–12" → [8, 12]; "12" → [12, 12]; "30–45 s" → [30, 45]. */
export function repRange(reps: string): [number, number] {
  const n = (reps.match(/\d+/g) ?? []).map(Number);
  return n.length ? [n[0], n[n.length - 1]] : [8, 12];
}

const bestWeight = (sets: LiftSet[]) => Math.max(0, ...sets.map((s) => s.weight ?? 0));

export type Suggestion = {
  weight: number | null;
  /** Reps to start each set at. */
  reps: number[];
  /** Why, as a translatable sentence with its values. */
  tip: string;
  vars: Record<string, string | number>;
  up: boolean;
};

/**
 * Today's starting numbers for a lift: last time's weight; a step up when every set reached the top of the rep
 * range. Missed reps keep the same weight.
 */
export function suggest(o: { history: LiftDay[]; reps: string; sets: number; equipment: Equipment; gym: Gym; lower?: boolean }): Suggestion {
  const [low, top] = repRange(o.reps);
  const fill = (n: number) => Array.from({ length: o.sets }, () => n);
  const last = o.history[0];
  if (!last) return { weight: null, reps: fill(low), tip: "First time: start light and leave two reps in the tank.", vars: {}, up: false };
  const done = last.sets.map((s) => s.reps).join(", ");
  if (!usesWeight(o.equipment) || bestWeight(last.sets) === 0) {
    const all = last.sets.length >= o.sets && last.sets.every((s) => s.reps >= top);
    const next = last.sets.map((s) => s.reps);
    return { weight: null, reps: Array.from({ length: o.sets }, (_, i) => Math.min(100, (next[i] ?? next.at(-1) ?? low) + (all ? 1 : 0))), tip: all ? "Last time: {reps} reps. Every set done, so try one more." : "Last time: {reps} reps. Same again.", vars: { reps: done }, up: all };
  }
  const best = bestWeight(last.sets);
  const atBest = last.sets.filter((s) => (s.weight ?? 0) === best);
  const earned = atBest.length >= Math.min(2, o.sets) && atBest.every((s) => s.reps >= top);
  if (earned) {
    const jump = o.lower && best >= 60 ? Math.max(5, stepFor(o.equipment, o.gym)) : stepFor(o.equipment, o.gym);
    const weight = roundToGym(best + jump, o.equipment, o.gym);
    return { weight, reps: fill(low), tip: "Last time: {kg} kg × {reps}. Every rep done, so go up.", vars: { kg: best, reps: done }, up: true };
  }
  return { weight: best, reps: Array.from({ length: o.sets }, (_, i) => Math.max(low, Math.min(top, atBest[i]?.reps ?? atBest.at(-1)?.reps ?? low))), tip: "Last time: {kg} kg × {reps}. Same weight, aim for one more rep.", vars: { kg: best, reps: done }, up: false };
}

/** Stalled: the same top weight in the last three sessions, over two weeks or more, never finishing the range. */
export function stalled(history: LiftDay[], reps: string): { kg: number; lighter: number } | null {
  const [, top] = repRange(reps);
  const last3 = history.slice(0, 3);
  if (last3.length < 3) return null;
  const kg = bestWeight(last3[0].sets);
  if (!kg || !last3.every((d) => bestWeight(d.sets) === kg && !d.sets.every((s) => s.reps >= top))) return null;
  if (Date.parse(last3[0].day) - Date.parse(last3[2].day) < 14 * 864e5) return null;
  return { kg, lighter: Math.round(kg * 0.9 * 2) / 2 };
}

/** Three lighter sets before the first heavy lift (not counted). Nothing for light weights. */
export function warmups(kg: number | null, e: Equipment, gym: Gym): { kg: number; reps: number }[] {
  if (!kg || kg < 30 || !usesWeight(e)) return [];
  const base = e === "barbell" || e === "smith" ? gym.barKg : 0;
  const steps = [{ kg: base || roundToGym(kg * 0.3, e, gym), reps: 10 }, { kg: roundToGym(kg * 0.6, e, gym), reps: 6 }, { kg: roundToGym(kg * 0.8, e, gym), reps: 3 }];
  return steps.filter((s, i) => s.kg < kg && (i === 0 || s.kg > steps[i - 1].kg));
}

/** Plates for one side of the bar, biggest first; null when the bar alone (or less) is the weight. */
export function platesPerSide(kg: number | null, e: Equipment, gym: Gym): number[] | null {
  if (!kg || !(e === "barbell" || e === "smith") || kg <= gym.barKg) return null;
  let left = (kg - gym.barKg) / 2;
  const out: number[] = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25, 0.5]) {
    if (p < gym.plateKg) break;
    while (left >= p - 1e-9) { out.push(p); left -= p; }
  }
  return left > 1e-6 ? null : out;
}

/** "Go lighter": about 10% less, rounded to what can be loaded. */
export const lighter = (kg: number | null, e: Equipment, gym: Gym) => (kg ? roundToGym(kg * 0.9, e, gym) : kg);

/** The kinds of workout the screen can log in one tap. */
export const QUICK_KINDS = ["walk", "run", "cycle", "swim", "yoga", "pilates", "dance", "sport", "class", "other"] as const;
export type QuickKind = (typeof QUICK_KINDS)[number];

const setsKey = (sets: LiftSet[]) => sets.map((s) => `${s.weight ?? ""}x${s.reps}`).sort().join(",");
/** The same sets, whatever their order. */
export const sameSets = (a: LiftSet[], b: LiftSet[]) => setsKey(a) === setsKey(b);

export type Waiting = { ownerId: string; date: string; exerciseId: string; sets: LiftSet[]; seen: LiftSet[][] };
const sameLift = (a: Waiting, b: Waiting) => a.ownerId === b.ownerId && a.date === b.date && a.exerciseId === b.exerciseId;

/** Add a save to what's waiting to be sent: it takes the place of an older one for the same lift and day. */
export function enqueue(queue: Waiting[], item: Waiting): Waiting[] {
  const old = queue.find((q) => sameLift(q, item));
  const seen = old ? [...old.seen, old.sets, ...item.seen] : item.seen;
  return [...queue.filter((q) => !sameLift(q, item)), { ...item, seen: seen.filter((s, i) => seen.findIndex((x) => sameSets(x, s)) === i).slice(-30) }];
}
/** This one has been dealt with. A newer save for the same lift, queued meanwhile, stays. */
export const dequeue = (queue: Waiting[], item: Waiting) => queue.filter((q) => !(sameLift(q, item) && sameSets(q.sets, item.sets)));

/** Exercises held for time: the count is seconds, not reps. */
export const isHold = (name: string) => /plank|wall sit|dead hang|hollow hold/i.test(name) && !/tap/i.test(name);
