/**
 * "What moves your weight": your own weeks, compared. For each habit, the weeks you did more of it
 * against the rest, by how your weight changed. Only clear, well-supported differences. Pure.
 */
import { addDays } from "@/lib/dates";

export type Daily = { date: string; weight?: number | null; sleepMin?: number | null; steps?: number | null; protein?: number | null; kcal?: number | null; lifted?: boolean };
export type Factor = "sleep" | "steps" | "protein" | "lifting" | "calories";
export type Mover = { factor: Factor; split: string; better: number; worse: number; weeksBetter: number; weeksWorse: number; helps: boolean };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const r2 = (n: number) => Math.round(n * 100) / 100;

type Week = { start: string; change: number; sleep: number | null; steps: number | null; proteinDays: number | null; liftDays: number; kcal: number | null };

/** Weeks (Mon–Sun) with a weight change: this week's average weight minus last week's. */
export function weeks(days: Daily[], today: string, count = 16, proteinGoal: number | null = null): Week[] {
  const monday = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
  const by = new Map<string, Daily[]>();
  for (const d of days) by.set(monday(d.date), [...(by.get(monday(d.date)) ?? []), d]);
  const out: Week[] = [];
  const thisWeek = monday(today);
  for (let i = count; i >= 1; i--) {
    const start = addDays(thisWeek, -7 * i);
    const prev = by.get(addDays(start, -7)) ?? [];
    const cur = by.get(start) ?? [];
    const w = (xs: Daily[]) => xs.map((x) => x.weight).filter((x): x is number => x != null);
    if (w(cur).length < 2 || w(prev).length < 1) continue;
    const avg = (f: (x: Daily) => number | null | undefined, min = 3) => { const v = cur.map(f).filter((x): x is number => x != null && x > 0); return v.length >= min ? mean(v) : null; };
    const prot = cur.filter((x) => x.protein != null && x.protein > 0);
    out.push({
      start,
      change: mean(w(cur)) - mean(w(prev)),
      sleep: avg((x) => x.sleepMin),
      steps: avg((x) => x.steps),
      proteinDays: proteinGoal && prot.length >= 3 ? prot.filter((x) => x.protein! >= proteinGoal).length : null,
      liftDays: new Set(cur.filter((x) => x.lifted).map((x) => x.date)).size,
      kcal: avg((x) => x.kcal),
    });
  }
  return out;
}

const SPLIT: Record<Factor, (v: number) => string> = {
  sleep: (v) => `${Math.floor(v / 60)}h${String(Math.round(v % 60)).padStart(2, "0")}+ sleep`,
  steps: (v) => `${(Math.round(v / 500) * 500).toLocaleString("en-IN")}+ steps a day`,
  protein: (v) => `${Math.ceil(v)}+ protein days`,
  lifting: (v) => `${Math.ceil(v)}+ lifting days`,
  calories: (v) => `under ${Math.round(v / 50) * 50} kcal a day`,
};

/**
 * The habits that line up with your weight moving the way you want (down for fat loss, unless
 * `goal` is "gain"). Needs 3+ weeks on each side and a gap of at least 0.15 kg a week.
 */
export function movers(ws: Week[], goal: "lose" | "gain" = "lose"): Mover[] {
  const get: Record<Factor, (w: Week) => number | null> = { sleep: (w) => w.sleep, steps: (w) => w.steps, protein: (w) => w.proteinDays, lifting: (w) => w.liftDays, calories: (w) => w.kcal };
  const out: Mover[] = [];
  for (const f of Object.keys(get) as Factor[]) {
    const has = ws.filter((w) => get[f](w) !== null);
    if (has.length < 6) continue;
    const cut = median(has.map((w) => get[f](w)!));
    // "More" is the good side, except calories, where fewer is.
    const good = has.filter((w) => (f === "calories" ? get[f](w)! < cut : get[f](w)! >= cut && get[f](w)! > 0));
    const rest = has.filter((w) => !good.includes(w));
    if (good.length < 3 || rest.length < 3) continue;
    const a = mean(good.map((w) => w.change)), b = mean(rest.map((w) => w.change));
    if (Math.abs(a - b) < 0.15) continue;
    out.push({ factor: f, split: SPLIT[f](cut), better: r2(a), worse: r2(b), weeksBetter: good.length, weeksWorse: rest.length, helps: goal === "lose" ? a < b : a > b });
  }
  return out.sort((x, y) => Math.abs(y.better - y.worse) - Math.abs(x.better - x.worse));
}
