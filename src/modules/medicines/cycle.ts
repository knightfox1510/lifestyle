import { addDays } from "@/lib/dates";

/**
 * A dose that changes on a cycle: "2 tablets for 14 days, then 1 tablet for 14 days, then again", or a taper
 * that stops repeating and stays on the last step ("3 for 5 days, 2 for 5 days, then 1"). Counted from the
 * medicine's start date. An amount of 0 is a break (e.g. 21 days on, 7 off). Pure; unit-tested.
 */
export type DoseStep = { amount: number; days: number };
export type Cycled = { dose_amount: number; start_date: string; dose_steps?: DoseStep[] | null; dose_steps_repeat?: boolean | null };

const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

export const hasCycle = (m: Cycled) => Boolean(m.dose_steps && m.dose_steps.length >= 2);
export const cycleLength = (steps: DoseStep[]) => steps.reduce((a, s) => a + s.days, 0);

export type StepOn = {
  index: number;
  amount: number;
  /** Day within this step, from 1. */
  day: number;
  /** This step's length. */
  of: number;
  /** When the next step starts and its amount (null when a taper has reached its last step). */
  next: { date: string; amount: number } | null;
};

/** Which step `date` falls in; null before the start or without a cycle. */
export function stepOn(m: Cycled, date: string): StepOn | null {
  if (!hasCycle(m) || date < m.start_date) return null;
  const steps = m.dose_steps!;
  const total = cycleLength(steps);
  if (total <= 0) return null;
  let n = diffDays(m.start_date, date);
  const repeat = m.dose_steps_repeat !== false;
  if (!repeat && n >= total) {
    const last = steps.length - 1;
    return { index: last, amount: steps[last].amount, day: n - (total - steps[last].days) + 1, of: steps[last].days, next: null };
  }
  n = n % total;
  for (let i = 0; i < steps.length; i++) {
    if (n < steps[i].days) {
      const nextIndex = i + 1 < steps.length ? i + 1 : repeat ? 0 : null;
      const next = nextIndex === null ? null : { date: addDays(date, steps[i].days - n), amount: steps[nextIndex].amount };
      return { index: i, amount: steps[i].amount, day: n + 1, of: steps[i].days, next };
    }
    n -= steps[i].days;
  }
  return null;
}

/**
 * The change coming tomorrow, if the cycle moves to another step then with a different dose (for the reminder the
 * day before): tomorrow's date, the new and old amounts, and how long the new step lasts.
 */
export function doseChangeTomorrow(m: Cycled & { active?: boolean; end_date?: string | null; times?: string[] }, today: string): { date: string; amount: number; from: number; days: number } | null {
  if (m.active === false || (m.times && !m.times.length)) return null;
  const now = stepOn(m, today);
  const tomorrow = addDays(today, 1);
  if (m.end_date && tomorrow > m.end_date) return null;
  // Starting tomorrow counts as a change only when it isn't the plain first day of a fixed dose.
  const then = stepOn(m, tomorrow);
  if (!then || then.day !== 1) return null;
  const from = now?.amount ?? 0;
  if (now && now.amount === then.amount) return null;
  if (!now) return null;
  return { date: tomorrow, amount: then.amount, from, days: then.of };
}

/** How much to take per dose on `date`: the cycle's step, else the fixed dose. */
export function amountOn(m: Cycled, date: string): number {
  return stepOn(m, date)?.amount ?? Number(m.dose_amount);
}

/** Average units per dose over one cycle (for refill maths); the last step for a finished taper. */
export function averageAmount(m: Cycled, from?: string): number {
  if (!hasCycle(m)) return Number(m.dose_amount);
  const steps = m.dose_steps!;
  if (m.dose_steps_repeat === false && from && diffDays(m.start_date, from) >= cycleLength(steps)) return steps[steps.length - 1].amount;
  return steps.reduce((a, s) => a + s.amount * s.days, 0) / Math.max(1, cycleLength(steps));
}

const units = (n: number, unit: string) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} ${unit}${n === 1 || unit.endsWith("s") ? "" : "s"}`;

/** "2 tablets × 14 days → 1 tablet × 14 days, repeating" */
export function describeCycle(steps: DoseStep[], unit: string, repeat: boolean): string {
  const parts = steps.map((s) => `${s.amount === 0 ? "break" : units(s.amount, unit)} × ${s.days} day${s.days === 1 ? "" : "s"}`);
  return `${parts.join(" → ")}${repeat ? ", repeating" : ", then stays on the last"}`;
}

/** Check steps from a form: 2–12 steps, 1–365 days each, amounts 0–1000, at least one non-zero. */
export function validSteps(steps: DoseStep[]): string | null {
  if (steps.length < 2) return "Add at least two steps, or turn off the changing dose.";
  if (steps.length > 12) return "Up to 12 steps.";
  for (const s of steps) {
    if (!Number.isInteger(s.days) || s.days < 1 || s.days > 365) return "Each step lasts 1 to 365 days.";
    if (!(s.amount >= 0 && s.amount <= 1000)) return "Each step's dose is 0 to 1000.";
  }
  if (!steps.some((s) => s.amount > 0)) return "At least one step needs a dose.";
  return null;
}
