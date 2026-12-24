/**
 * When each muscle was last trained, sets this week, and whether it's recovering, ready or due; and for one exercise,
 * your last session and best. From your logged sets (main muscle counts a set, helpers half). Pure.
 */
import { MUSCLES, e1rm, type Muscle } from "@/modules/body/muscles";
import { findExercise } from "@/modules/fitness/library";

export type LoggedSet = { performed_on: string; exercise: string; muscle: Muscle | null; weight_kg: number | null; reps: number };
export type MuscleRecency = { last: string | null; daysAgo: number | null; week: number; status: "recovering" | "ready" | "due" | "never" };

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/**
 * Per muscle. A muscle worked hard (main muscle, 3+ sets) in the last 2 days is recovering; one not trained for
 * 7+ days is due; never logged is never. "This week" is the last 7 days including today.
 */
export function muscleRecency(sets: LoggedSet[], today: string): Record<Muscle, MuscleRecency> {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, { last: null, daysAgo: null, week: 0, status: "never" }])) as Record<Muscle, MuscleRecency>;
  const hardOn = new Map<string, number>(); // muscle|date → main-muscle sets that day
  for (const s of sets) {
    if (s.performed_on > today) continue;
    const info = findExercise(s.exercise);
    const main = s.muscle ?? info?.muscle ?? null;
    const helpers = info && info.muscle === main ? info.helpers : [];
    const recent = days(s.performed_on, today) < 7;
    for (const [m, w] of [...(main ? [[main, 1] as const] : []), ...helpers.map((h) => [h, 0.5] as const)]) {
      const r = out[m];
      if (recent) r.week += w;
      if (!r.last || s.performed_on > r.last) r.last = s.performed_on;
    }
    if (main) hardOn.set(`${main}|${s.performed_on}`, (hardOn.get(`${main}|${s.performed_on}`) ?? 0) + 1);
  }
  for (const m of MUSCLES) {
    const r = out[m];
    if (!r.last) continue;
    r.daysAgo = days(r.last, today);
    r.week = Math.round(r.week * 10) / 10;
    const hardRecently = [0, 1].some((d) => (hardOn.get(`${m}|${addDay(today, -d)}`) ?? 0) >= 3);
    r.status = hardRecently ? "recovering" : r.daysAgo >= 7 ? "due" : "ready";
  }
  return out;
}

function addDay(d: string, n: number) {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export type ExerciseHistory = { lastDate: string; lastSets: { weight_kg: number | null; reps: number }[]; bestWeight: number | null; bestE1rm: number | null; bestReps: number };

/** Your history with one exercise (its name or any alias of the same library entry). */
export function exerciseHistory(sets: LoggedSet[], name: string): ExerciseHistory | null {
  const target = findExercise(name)?.id ?? null;
  const key = name.trim().toLowerCase();
  const mine = sets.filter((s) => (target ? findExercise(s.exercise)?.id === target : s.exercise.trim().toLowerCase() === key));
  if (!mine.length) return null;
  const lastDate = mine.reduce((a, s) => (s.performed_on > a ? s.performed_on : a), mine[0].performed_on);
  const weights = mine.map((s) => s.weight_kg).filter((w): w is number => w !== null && w > 0);
  const e1 = mine.map((s) => (s.weight_kg ? e1rm(s.weight_kg, s.reps) : null)).filter((x): x is number => x !== null);
  return {
    lastDate,
    lastSets: mine.filter((s) => s.performed_on === lastDate).map((s) => ({ weight_kg: s.weight_kg, reps: s.reps })),
    bestWeight: weights.length ? Math.max(...weights) : null,
    bestE1rm: e1.length ? Math.max(...e1) : null,
    bestReps: Math.max(...mine.map((s) => s.reps)),
  };
}

/** "60 kg × 8, 8, 7" or "12, 10 reps": a session in a few words. */
export function sessionLabel(all: { weight_kg: number | null; reps: number }[]): string {
  if (!all.length) return "";
  // A long day reads as its first five sets and how many more.
  const more = all.length > 5 ? ` +${all.length - 5}` : "";
  const sets = all.slice(0, 5);
  const w = sets[0].weight_kg;
  const same = sets.every((s) => s.weight_kg === w);
  const reps = sets.map((s) => s.reps).join(", ");
  if (!w) return `${reps} reps${more}`;
  return (same ? `${w} kg × ${reps}` : sets.map((s) => `${s.weight_kg ?? 0}×${s.reps}`).join(", ")) + more;
}
