/** The monthly body recap: how weight, waist, lean mass and lifts moved over one calendar month. Pure. */
import { composition, type Point } from "@/modules/body/recomp";
import { e1rm, type StrengthSet } from "@/modules/body/muscles";

const round1 = (n: number) => Math.round(n * 10) / 10;
const inMonth = (d: string, month: string) => d.slice(0, 7) === month;

/** First and last reading inside the month, and the change between them (null with fewer than two). */
export function monthChange(points: Point[], month: string): { start: number; end: number; change: number } | null {
  const p = points.filter((x) => inMonth(x.date, month)).sort((a, b) => a.date.localeCompare(b.date));
  if (p.length < 2) return null;
  return { start: p[0].value, end: p.at(-1)!.value, change: round1(p.at(-1)!.value - p[0].value) };
}

export type MonthRecap = {
  month: string;
  weight: ReturnType<typeof monthChange>;
  waist: ReturnType<typeof monthChange>;
  bodyFat: ReturnType<typeof monthChange>;
  lean: { start: number; end: number; change: number } | null;
  lifts: { name: string; start: number; end: number; change: number }[];
  liftDays: number;
  sets: number;
};

export function monthRecap(o: { month: string; weights: Point[]; waist: Point[]; bodyFat: Point[]; sets: StrengthSet[] }): MonthRecap {
  const weight = monthChange(o.weights, o.month);
  const bodyFat = monthChange(o.bodyFat, o.month);
  // Lean mass needs a weight on (or near) the days body fat was measured: use the month's first and last weights.
  const lean = weight && bodyFat ? (() => {
    const a = composition(weight.start, bodyFat.start).leanKg, b = composition(weight.end, bodyFat.end).leanKg;
    return { start: a, end: b, change: round1(b - a) };
  })() : null;
  const sets = o.sets.filter((s) => inMonth(s.performed_on, o.month));
  // Each lift's best estimated 1RM in the first and the second half of the month.
  const by = new Map<string, { name: string; early: number; late: number }>();
  for (const s of sets) {
    const est = s.weight_kg !== null ? e1rm(Number(s.weight_kg), s.reps) : null;
    if (est === null) continue;
    const key = s.exercise.trim().toLowerCase();
    const row = by.get(key) ?? { name: s.exercise.trim(), early: 0, late: 0 };
    if (Number(s.performed_on.slice(8)) <= 15) row.early = Math.max(row.early, est);
    else row.late = Math.max(row.late, est);
    by.set(key, row);
  }
  const lifts = [...by.values()].filter((r) => r.early && r.late).map((r) => ({ name: r.name, start: Math.round(r.early), end: Math.round(r.late), change: Math.round(r.late - r.early) })).sort((a, b) => b.end - a.end).slice(0, 4);
  return { month: o.month, weight, waist: monthChange(o.waist, o.month), bodyFat, lean, lifts, liftDays: new Set(sets.map((s) => s.performed_on)).size, sets: sets.length };
}

/** One line for the recap's headline. Fat loss with lean mass held (or rising) is the win. */
export function recapHeadline(r: MonthRecap): "recomp" | "lost" | "held" | "gained" | "early" {
  if (!r.weight) return "early";
  if (r.weight.change < -0.2 && (r.lean === null || r.lean.change >= -0.3)) return r.lean ? "recomp" : "lost";
  if (r.weight.change > 0.5) return "gained";
  return "held";
}
