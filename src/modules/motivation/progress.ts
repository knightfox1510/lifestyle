/** The counting behind the comeback card, the weekly promise, the treat and then-vs-now. Pure. */
import { addDays } from "@/lib/dates";

const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

/** Whole days with nothing logged up to yesterday; 0 if today has something, or there is no history. */
export function quietDays(active: Iterable<string>, today: string) {
  const days = [...new Set(active)].filter((d) => d <= today).sort();
  const last = days.at(-1);
  return !last || last === today ? 0 : Math.max(0, dayNo(today) - dayNo(last) - 1);
}

/** How many times a gap of two days or more was followed by coming back. */
export function comebacks(active: Iterable<string>) {
  const days = [...new Set(active)].sort();
  return days.filter((d, i) => i > 0 && dayNo(d) - dayNo(days[i - 1]) > 2).length;
}

export const PROMISE_KINDS = ["walk", "gym", "protein", "custom"] as const;
export type PromiseKind = (typeof PROMISE_KINDS)[number];

/** The days a promise counts as kept: what the logs show, plus days ticked by hand. */
export function promiseDays(weekStart: string, ticks: string[], logged: Iterable<string>) {
  const end = addDays(weekStart, 6);
  return [...new Set([...ticks, ...logged])].filter((d) => d >= weekStart && d <= end).sort();
}

export function treatProgress(o: { goal: number; per: number; since: string }, workoutDays: Iterable<string>) {
  const n = [...new Set(workoutDays)].filter((d) => d >= o.since).length;
  return { saved: Math.min(o.goal, n * o.per), goal: o.goal, workouts: n };
}

const MILESTONES = [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000];
export function nextMilestone(total: number) {
  const target = MILESTONES.find((m) => m > total);
  return target ? { n: target - total, target } : null;
}

export type Change = { label: string; from: number; to: number; unit: string };
type Point = { date: string; value: number };
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Then vs now: only things that got better, each needing two weeks between "then" and "now". */
export function thenAndNow(o: { today: string; lifts: { exercise: string; date: string; kg: number }[]; steps: Point[]; protein: Point[]; waist: Point[]; weight: Point[] }): Change[] {
  const out: Change[] = [];
  const by = new Map<string, Map<string, number>>();
  for (const l of o.lifts) {
    const days = by.get(l.exercise) ?? new Map<string, number>();
    days.set(l.date, Math.max(days.get(l.date) ?? 0, l.kg));
    by.set(l.exercise, days);
  }
  const lifts: Change[] = [];
  for (const [exercise, days] of by) {
    const sorted = [...days].sort(([a], [b]) => a.localeCompare(b));
    const [first, last] = [sorted[0], sorted.at(-1)!];
    if (dayNo(last[0]) - dayNo(first[0]) >= 14 && last[1] > first[1] && first[1] > 0) lifts.push({ label: exercise, from: first[1], to: last[1], unit: "kg" });
  }
  out.push(...lifts.sort((a, b) => b.to / b.from - a.to / a.from).slice(0, 3));
  // Averages: the first two weeks logged against the last two.
  const averaged = (label: string, pts: Point[], unit: string) => {
    const s = [...pts].sort((a, b) => a.date.localeCompare(b.date));
    if (!s.length) return;
    const early = s.filter((p) => dayNo(p.date) - dayNo(s[0].date) < 14);
    const late = s.filter((p) => dayNo(o.today) - dayNo(p.date) < 14 && dayNo(p.date) - dayNo(s[0].date) >= 14);
    if (early.length < 4 || late.length < 4) return;
    const [from, to] = [Math.round(avg(early.map((p) => p.value))), Math.round(avg(late.map((p) => p.value)))];
    if (to > from) out.push({ label, from, to, unit });
  };
  averaged("Daily steps", o.steps, "");
  averaged("Protein a day", o.protein, "g");
  for (const [label, pts, unit] of [["Waist", o.waist, "cm"], ["Weight", o.weight, "kg"]] as const) {
    const s = [...pts].sort((a, b) => a.date.localeCompare(b.date));
    if (s.length >= 2 && dayNo(s.at(-1)!.date) - dayNo(s[0].date) >= 14 && s.at(-1)!.value < s[0].value) out.push({ label, from: s[0].value, to: s.at(-1)!.value, unit });
  }
  return out;
}

/** Waist down by half a centimetre or more over about a fortnight while the weight held within 300 g. */
export function waistWhileSteady(waist: Point[], weight: Point[], today: string): number | null {
  const change = (pts: Point[]) => {
    const s = pts.filter((p) => dayNo(today) - dayNo(p.date) <= 28).sort((a, b) => a.date.localeCompare(b.date));
    return s.length >= 2 && dayNo(s.at(-1)!.date) - dayNo(s[0].date) >= 7 ? s.at(-1)!.value - s[0].value : null;
  };
  const [w, kg] = [change(waist), change(weight)];
  return w !== null && kg !== null && w <= -0.5 && Math.abs(kg) <= 0.3 ? Math.round(-w * 10) / 10 : null;
}
