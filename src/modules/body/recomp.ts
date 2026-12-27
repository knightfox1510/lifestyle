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

export type ReadinessReason = { kind: "sleep" | "hrv" | "rhr"; value: number; /** sleep: minutes vs 7 h; hrv: % vs usual; rhr: bpm vs usual */ diff: number; effect: "good" | "neutral" | "bad" };

/** Why readiness is what it is: each part that went in, worst first. */
export function readinessReasons(r: { hrv: number | null; hrvBase: number | null; rhr: number | null; rhrBase: number | null; sleep: number | null }): ReadinessReason[] {
  const out: (ReadinessReason & { weight: number })[] = [];
  if (r.sleep !== null) {
    const diff = r.sleep - 420;
    out.push({ kind: "sleep", value: r.sleep, diff, effect: diff >= 0 ? "good" : diff > -30 ? "neutral" : "bad", weight: diff / 6 });
  }
  if (r.hrv !== null && r.hrvBase) {
    const diff = Math.round(((r.hrv - r.hrvBase) / r.hrvBase) * 100);
    out.push({ kind: "hrv", value: r.hrv, diff, effect: diff >= 8 ? "good" : diff > -8 ? "neutral" : "bad", weight: diff });
  }
  if (r.rhr !== null && r.rhrBase) {
    const diff = r.rhr - r.rhrBase;
    out.push({ kind: "rhr", value: r.rhr, diff, effect: diff <= -3 ? "good" : diff < 3 ? "neutral" : "bad", weight: -diff * 4 });
  }
  return out.sort((a, b) => a.weight - b.weight).map((x) => ({ kind: x.kind, value: x.value, diff: x.diff, effect: x.effect }));
}

/** A short plain line for a readiness reason (phone widgets): "Resting HR 5 above usual", "Sleep 68 min short of 7 h". */
export function reasonShort(r: ReadinessReason): string {
  if (r.kind === "sleep") return r.diff >= 0 ? "Slept 7 h or more" : `Sleep ${-r.diff} min short of 7 h`;
  if (r.kind === "hrv") return r.effect === "neutral" ? "HRV about usual" : `HRV ${Math.abs(r.diff)}% ${r.diff > 0 ? "above" : "below"} usual`;
  return r.effect === "neutral" ? "Resting HR about usual" : `Resting HR ${Math.abs(r.diff)} ${r.diff > 0 ? "above" : "below"} usual`;
}

/** Your normal range from earlier days: mean ± one standard deviation (null with fewer than 7 values). */
export function normalBand(values: (number | null)[]): { mean: number; low: number; high: number } | null {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 7) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  return { mean: Math.round(mean * 10) / 10, low: Math.round((mean - sd) * 10) / 10, high: Math.round((mean + sd) * 10) / 10 };
}

export type GoalPace = {
  /** kg a week needed from now to hit the target weight by the date (null without a date). */
  needKgPerWeek: number | null;
  /** When you'd reach the target at the current pace (null when not heading there). */
  eta: string | null;
  status: "reached" | "ahead" | "on_track" | "behind" | "wrong_way" | "no_trend" | "no_date";
  kgToGo: number;
  /** Body-fat points still to lose to the target (null without both). */
  fatToGo: number | null;
};

/**
 * Against your own goal: how fast you need to go to reach the target weight by its date, when you'd
 * get there at today's pace, and whether that's ahead, on track (within 15% of the needed pace) or behind.
 */
export function goalPace(o: { latest: number; target: number; targetDate: string | null; today: string; rate: number | null; bodyFat: number | null; targetBodyFat: number | null }): GoalPace {
  const toGo = Math.round((o.latest - o.target) * 10) / 10; // positive: still to lose
  const fatToGo = o.bodyFat !== null && o.targetBodyFat !== null ? Math.round((o.bodyFat - o.targetBodyFat) * 10) / 10 : null;
  const losing = toGo > 0;
  if (Math.abs(toGo) < 0.3) return { needKgPerWeek: 0, eta: null, status: "reached", kgToGo: toGo, fatToGo };
  const weeksLeft = o.targetDate ? (Date.parse(`${o.targetDate}T12:00:00Z`) - Date.parse(`${o.today}T12:00:00Z`)) / (7 * 864e5) : null;
  const need = weeksLeft !== null && weeksLeft > 0 ? Math.round((-toGo / weeksLeft) * 100) / 100 : null;
  const headingThere = o.rate !== null && (losing ? o.rate < -0.02 : o.rate > 0.02);
  const eta = headingThere ? new Date(Date.parse(`${o.today}T12:00:00Z`) + (Math.abs(toGo) / Math.abs(o.rate!)) * 7 * 864e5).toISOString().slice(0, 10) : null;
  if (o.rate === null) return { needKgPerWeek: need, eta, status: "no_trend", kgToGo: toGo, fatToGo };
  if (!headingThere) return { needKgPerWeek: need, eta, status: "wrong_way", kgToGo: toGo, fatToGo };
  if (need === null) return { needKgPerWeek: null, eta, status: "no_date", kgToGo: toGo, fatToGo };
  const ratio = Math.abs(o.rate) / Math.abs(need);
  return { needKgPerWeek: need, eta, status: ratio > 1.15 ? "ahead" : ratio >= 0.85 ? "on_track" : "behind", kgToGo: toGo, fatToGo };
}
