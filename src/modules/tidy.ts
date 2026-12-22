/** Keeping the app small: features to offer hiding, and hidden ones worth suggesting again. Pure. */
import { addDays } from "@/lib/dates";
import { ALWAYS } from "./packs";

/** Which feature a path belongs to (longest matching href wins). */
export function featureFor(path: string, hrefs: { key: string; href: string }[]): string | null {
  const hit = hrefs.filter((h) => path === h.href || path.startsWith(`${h.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return hit?.key ?? null;
}

/**
 * Features you have on but haven't opened in 30 days (on this device). Only once there's 30 days
 * of history to go on, never the daily basics, and oldest first.
 */
export function staleFeatures(shown: string[], visits: Record<string, string>, since: string | null, today: string): string[] {
  const cutoff = addDays(today, -30);
  if (!since || since > cutoff) return [];
  return shown
    .filter((k) => !ALWAYS.includes(k) && (visits[k] ?? since) <= cutoff)
    .sort((a, b) => (visits[a] ?? since).localeCompare(visits[b] ?? since));
}

export type Signals = { mealPlanThisWeek: boolean; bodyGoal: boolean; liftsLogged: boolean; groceriesUsed: boolean; tasksOpen: number };
const RULES: { key: string; when: (s: Signals) => boolean; why: string }[] = [
  { key: "recipes", when: (s) => s.mealPlanThisWeek, why: "You're planning meals: Recipes fill the week plan and the grocery list in one go." },
  { key: "fitness", when: (s) => s.bodyGoal, why: "You've set a weight goal: logging lifts keeps the muscle while the fat goes." },
  { key: "body_recomp", when: (s) => s.liftsLogged, why: "You're lifting: Body shows what it's doing to your weight, waist and lean mass." },
  { key: "pantry", when: (s) => s.groceriesUsed, why: "You keep a grocery list: Pantry adds things back when they run out and flags what's expiring." },
  { key: "goals", when: (s) => s.tasksOpen >= 5, why: "You have a few things to do: Goals and planner puts them on a day, with focus sessions." },
];

/** One hidden feature worth turning back on, with why; skips ones you've said "not now" to. */
export function suggestFeature(hidden: string[], available: string[], s: Signals, dismissed: string[]): { key: string; why: string } | null {
  const r = RULES.find((x) => hidden.includes(x.key) && available.includes(x.key) && !dismissed.includes(x.key) && x.when(s));
  return r ? { key: r.key, why: r.why } : null;
}
