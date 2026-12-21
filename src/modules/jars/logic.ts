/**
 * Savings jars: how full, how fast, and when. Amounts are typed in by hand, so
 * this is only arithmetic on the entries. Pure and unit-tested.
 */
import { dayNum } from "@/modules/goals/logic";
import type { JarEntry } from "@/lib/types";

export const QUICK_ADD = [1000, 5000, 10000] as const;

const iso = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;

export const balance = (entries: Pick<JarEntry, "amount">[]) => round2(entries.reduce((n, e) => n + Number(e.amount), 0));

/** 0 to 100, whole percent; a jar is only "100" when it is really full. */
export function jarPct(saved: number, target: number): number {
  if (target <= 0) return 0;
  const p = (saved / target) * 100;
  if (p >= 100) return 100;
  return Math.max(0, Math.min(99, Math.floor(p)));
}

export function formatMoney(n: number, currency = "INR", locale = "en-IN") {
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
}

export type JarPace =
  | { state: "funded" }
  | { state: "no-data"; needPerMonth: number | null }
  | { state: "on-track" | "behind" | "steady"; perMonth: number; eta: string; needPerMonth: number | null };

/**
 * From the last 90 days of net deposits: how much goes in per month, when the
 * jar fills at that rate, and (with a target date) whether that is in time.
 * Without a date there is nothing to be late for, so it is just "steady".
 */
export function jarPace(opts: { entries: Pick<JarEntry, "amount" | "entry_date">[]; target: number; targetDate: string | null; today: string }): JarPace {
  const { entries, target, targetDate, today } = opts;
  const saved = balance(entries);
  if (saved >= target) return { state: "funded" };
  const left = target - saved;
  const todayN = dayNum(today);
  const needPerMonth = targetDate && dayNum(targetDate) > todayN ? Math.ceil(left / ((dayNum(targetDate) - todayN) / 30.44)) : null;
  const recent = entries.filter((e) => dayNum(e.entry_date) > todayN - 90 && dayNum(e.entry_date) <= todayN);
  const net = recent.reduce((n, e) => n + Number(e.amount), 0);
  if (net <= 0) return { state: "no-data", needPerMonth };
  const perMonth = Math.round((net / 90) * 30.44);
  const days = Math.ceil(left / (net / 90));
  const eta = iso(todayN + days);
  const state = !targetDate ? "steady" : eta <= targetDate ? "on-track" : "behind";
  return { state, perMonth, eta, needPerMonth };
}

/** Where the surface of the liquid sits in the 150-high jar drawing (full = near the neck, empty = the base). */
export const jarFillY = (pct: number) => 142 - Math.round(pct * 1.12);
