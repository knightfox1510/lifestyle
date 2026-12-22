/** Things for two: the weekly challenge and the household garden. Pure. */
import { addDays } from "@/lib/dates";

// ------------------------------------------------------------------ challenge

export type ChallengeKind = "closed" | "workouts" | "steps";
export type Challenge = { kind: ChallengeKind; target: number; parts: { name: string; value: number }[]; total: number; done: boolean; reward: string };

const TARGET: Record<ChallengeKind, number> = { closed: 8, workouts: 7, steps: 120_000 };
export const REWARDS = [
  "You pick tonight's show together, no vetoes.",
  "Breakfast out on Sunday.",
  "A lazy morning: no alarms, chai in bed.",
  "A walk to somewhere new.",
  "Cook one meal together, start to finish.",
  "Put ₹500 in a shared jar.",
];

/** Monday-based week number since 2026-01-05, so the pick is the same all week for both of you. */
export function weekIndex(date: string): number {
  return Math.floor((Date.parse(`${date}T12:00:00Z`) - Date.parse("2026-01-05T12:00:00Z")) / (7 * 86_400_000));
}

/**
 * This week's shared challenge, from what both of you share with each other: closed days, workouts
 * or steps, taking turns week by week. Null with fewer than two people or nothing both share.
 */
export function weeklyChallenge(people: { name: string; closedDays: number | null; workouts: number | null; steps: number | null }[], weekStart: string): Challenge | null {
  if (people.length < 2) return null;
  const pair = people.slice(0, 2);
  const value = (k: ChallengeKind, p: (typeof pair)[number]) => (k === "closed" ? p.closedDays : k === "workouts" ? p.workouts : p.steps);
  const kinds = (["closed", "workouts", "steps"] as ChallengeKind[]).filter((k) => pair.every((p) => value(k, p) !== null));
  if (!kinds.length) return null;
  const w = Math.max(0, weekIndex(weekStart));
  const kind = kinds[w % kinds.length];
  const parts = pair.map((p) => ({ name: p.name, value: value(kind, p)! }));
  const total = parts.reduce((a, p) => a + p.value, 0);
  return { kind, target: TARGET[kind], parts, total, done: total >= TARGET[kind], reward: REWARDS[w % REWARDS.length] };
}

// --------------------------------------------------------------------- garden

export type Plant = { name: string; stage: "seed" | "sprout" | "bush" | "tree"; growth: number; blooms: boolean[]; wilting: boolean; daysThisYear: number };

/**
 * A plant per person, grown from the days they logged anything (dates only, as the streak uses):
 * bigger with more days this year, a flower for each of the last 14 days logged, and drooping a
 * little after three quiet days.
 */
export function plant(name: string, dates: Set<string>, today: string): Plant {
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const daysThisYear = [...dates].filter((d) => d >= yearStart && d <= today).length;
  const growth = Math.min(1, daysThisYear / 200);
  const stage = daysThisYear >= 60 ? "tree" : daysThisYear >= 15 ? "bush" : daysThisYear >= 1 ? "sprout" : "seed";
  const blooms = Array.from({ length: 14 }, (_, i) => dates.has(addDays(today, i - 13)));
  const wilting = daysThisYear > 0 && ![0, 1, 2].some((i) => dates.has(addDays(today, -i)));
  return { name, stage, growth, blooms, wilting, daysThisYear };
}

/** Butterflies: days in the last week you both logged. */
export function butterflies(a: Set<string>, b: Set<string>, today: string): number {
  return Array.from({ length: 7 }, (_, i) => addDays(today, -i)).filter((d) => a.has(d) && b.has(d)).length;
}
