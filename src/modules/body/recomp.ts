/** Body recomposition: is fat coming off while muscle stays? Pure, so it can be tested. */

export type Point = { date: string; value: number };
const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400000;

/** Least-squares slope per week over the points (null with fewer than 3 points or under a week of span). */
export function weeklyRate(points: Point[]): number | null {
  if (points.length < 3) return null;
  const xs = points.map((p) => day(p.date));
  if (Math.max(...xs) - Math.min(...xs) < 7) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = points.reduce((a, p) => a + p.value, 0) / points.length;
  let num = 0, den = 0;
  points.forEach((p, i) => { num += (xs[i] - mx) * (p.value - my); den += (xs[i] - mx) ** 2; });
  return den ? Math.round((num / den) * 7 * 100) / 100 : null;
}

/** Lean and fat mass from a weight and body-fat reading. */
export function composition(weightKg: number, bodyFatPct: number) {
  const fat = Math.round(weightKg * bodyFatPct) / 100;
  return { fatKg: Math.round(fat * 10) / 10, leanKg: Math.round((weightKg - fat) * 10) / 10 };
}

/** Grams of protein a day for a recomp: 1.6 g per kg (the low end of what helps keep muscle in a deficit). */
export const proteinTarget = (weightKg: number) => Math.round(weightKg * 1.6);

export type Verdict = "on_track" | "too_fast" | "stalled" | "gaining" | "early";

/**
 * The headline: losing about 0.25–1% of body weight a week is a good fat-loss pace that keeps muscle.
 * Faster risks muscle; flat for weeks means the deficit has closed (unless body fat is still falling: that's recomposition).
 */
export function recompVerdict(o: { weightRate: number | null; weightKg: number | null; fatRate: number | null }): Verdict {
  if (o.weightRate === null || o.weightKg === null) return "early";
  const pct = (o.weightRate / o.weightKg) * 100;
  if (pct < -1) return "too_fast";
  if (pct <= -0.25) return "on_track";
  if (o.fatRate !== null && o.fatRate < -0.1) return "on_track";
  if (pct > 0.25) return "gaining";
  return "stalled";
}

/**
 * Readiness, 0–100, from last night against your own 60-day normal: HRV above normal and resting heart rate
 * below it are good signs, and so is 7 hours or more of sleep. Null without at least a week of history.
 */
export function readiness(days: { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[], today: string): { score: number; hrv: number | null; hrvBase: number | null; rhr: number | null; rhrBase: number | null; sleep: number | null } | null {
  const sorted = [...days].filter((d) => d.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const last = sorted.at(-1);
  if (!last || sorted.length < 7) return null;
  const base = sorted.slice(0, -1).slice(-60);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length >= 5 ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const hrvBase = avg(base.map((d) => d.hrv_ms));
  const rhrBase = avg(base.map((d) => d.resting_hr));
  let score = 60;
  let parts = 0;
  if (last.hrv_ms !== null && hrvBase) { score += Math.max(-25, Math.min(25, ((last.hrv_ms - hrvBase) / hrvBase) * 100)); parts++; }
  if (last.resting_hr !== null && rhrBase) { score += Math.max(-20, Math.min(15, ((rhrBase - last.resting_hr) / rhrBase) * 200)); parts++; }
  if (last.sleep_minutes !== null) { score += Math.max(-20, Math.min(10, (last.sleep_minutes - 420) / 6)); parts++; }
  if (!parts) return null;
  return {
    score: Math.round(Math.max(0, Math.min(100, score))),
    hrv: last.hrv_ms, hrvBase: hrvBase === null ? null : Math.round(hrvBase),
    rhr: last.resting_hr, rhrBase: rhrBase === null ? null : Math.round(rhrBase),
    sleep: last.sleep_minutes,
  };
}

/** Your normal range from earlier days: mean ± one standard deviation (null with fewer than 7 values). */
export function normalBand(values: (number | null)[]): { mean: number; low: number; high: number } | null {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 7) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  return { mean: Math.round(mean * 10) / 10, low: Math.round((mean - sd) * 10) / 10, high: Math.round((mean + sd) * 10) / 10 };
}
