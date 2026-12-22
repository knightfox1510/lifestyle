/**
 * Badges: a shelf of things you've done, worked out from what you've logged (nothing stored).
 * Each has a target and your progress toward it. A badge for a module you don't use is left off. Pure.
 */

export type BadgeStats = {
  closedDays: number;
  bestStreak: number;
  doses: number | null;
  meals: number | null;
  proteinDays: number | null;
  weighIns: number | null;
  campsReached: number | null;
  summit: boolean | null;
  sets: number | null;
  records: number | null;
  balancedWeeks: number | null;
  journalEntries: number | null;
  goalsDone: number | null;
  focusSessions: number | null;
  jarsFilled: number | null;
  cheersSent: number | null;
  inStepDays: number | null;
  /** Keys from the older milestone table that badges reuse (water week, leak-free week). */
  milestones: Set<string>;
};

export type BadgeGroup = "showing_up" | "body" | "strength" | "health" | "mind" | "together";
export type BadgeIcon = "flame" | "check" | "scale" | "flag" | "mountain" | "egg" | "dumbbell" | "trophy" | "scale3d" | "pill" | "utensils" | "droplet" | "shield" | "book" | "target" | "timer" | "jar" | "heart" | "users";
export type Badge = { key: string; group: BadgeGroup; title: string; detail: string; icon: BadgeIcon; value: number; target: number; earned: boolean };

type Def = { key: string; group: BadgeGroup; title: string; detail: string; icon: BadgeIcon; target: number; of: (s: BadgeStats) => number | null };
const bool = (b: boolean | null) => (b === null ? null : b ? 1 : 0);

export const BADGES: Def[] = [
  { key: "first_close", group: "showing_up", title: "First day closed", detail: "Every ring filled in one day.", icon: "check", target: 1, of: (s) => s.closedDays },
  { key: "closed_30", group: "showing_up", title: "Thirty closed days", detail: "A month of full days, in any order.", icon: "check", target: 30, of: (s) => s.closedDays },
  { key: "streak_7", group: "showing_up", title: "Week on fire", detail: "A 7-day streak.", icon: "flame", target: 7, of: (s) => s.bestStreak },
  { key: "streak_30", group: "showing_up", title: "Month on fire", detail: "A 30-day streak.", icon: "flame", target: 30, of: (s) => s.bestStreak },
  { key: "streak_100", group: "showing_up", title: "Hundred club", detail: "A 100-day streak. It's a habit now.", icon: "flame", target: 100, of: (s) => s.bestStreak },
  { key: "weighins_20", group: "body", title: "Steady scale", detail: "20 weigh-ins: the trend is real now.", icon: "scale", target: 20, of: (s) => s.weighIns },
  { key: "first_camp", group: "body", title: "Base camp", detail: "First camp on the way to your goal weight.", icon: "flag", target: 1, of: (s) => s.campsReached },
  { key: "summit", group: "body", title: "Summit", detail: "You reached your target weight.", icon: "mountain", target: 1, of: (s) => bool(s.summit) },
  { key: "protein_30", group: "body", title: "Protein pro", detail: "30 days at your protein target.", icon: "egg", target: 30, of: (s) => s.proteinDays },
  { key: "sets_100", group: "strength", title: "Hundred sets", detail: "100 sets logged.", icon: "dumbbell", target: 100, of: (s) => s.sets },
  { key: "sets_1000", group: "strength", title: "Iron thousand", detail: "1,000 sets logged.", icon: "dumbbell", target: 1000, of: (s) => s.sets },
  { key: "first_pr", group: "strength", title: "First record", detail: "Beat your best on a lift.", icon: "trophy", target: 1, of: (s) => s.records },
  { key: "prs_25", group: "strength", title: "Record breaker", detail: "25 personal bests.", icon: "trophy", target: 25, of: (s) => s.records },
  { key: "balanced_week", group: "strength", title: "Balanced week", detail: "10+ hard sets for every big muscle in one week.", icon: "scale3d", target: 1, of: (s) => s.balancedWeeks },
  { key: "doses_30", group: "health", title: "On time", detail: "30 doses taken and logged.", icon: "pill", target: 30, of: (s) => s.doses },
  { key: "meals_100", group: "health", title: "Food diarist", detail: "100 meals logged.", icon: "utensils", target: 100, of: (s) => s.meals },
  { key: "water_week", group: "health", title: "Hydrated week", detail: "Water goal 7 days running.", icon: "droplet", target: 1, of: (s) => (s.milestones.has("water_week") ? 1 : 0) },
  { key: "leak_free_week", group: "health", title: "Dry week", detail: "A week with no leaks logged.", icon: "shield", target: 1, of: (s) => (s.milestones.has("leak_free_week") ? 1 : null) },
  { key: "journal_30", group: "mind", title: "Thirty pages", detail: "30 journal entries.", icon: "book", target: 30, of: (s) => s.journalEntries },
  { key: "goal_done", group: "mind", title: "Done and dusted", detail: "Finished a goal.", icon: "target", target: 1, of: (s) => s.goalsDone },
  { key: "focus_10", group: "mind", title: "Deep work", detail: "10 focus sessions.", icon: "timer", target: 10, of: (s) => s.focusSessions },
  { key: "jar_full", group: "together", title: "Jar filled", detail: "A savings jar reached its target.", icon: "jar", target: 1, of: (s) => s.jarsFilled },
  { key: "cheers_20", group: "together", title: "Cheerleader", detail: "20 cheers sent.", icon: "heart", target: 20, of: (s) => s.cheersSent },
  { key: "in_step_7", group: "together", title: "In step", detail: "7 days in a row you both logged.", icon: "users", target: 7, of: (s) => s.inStepDays },
];

export function badges(s: BadgeStats): Badge[] {
  const out: Badge[] = [];
  for (const d of BADGES) {
    const v = d.of(s);
    if (v === null) continue;
    out.push({ key: d.key, group: d.group, title: d.title, detail: d.detail, icon: d.icon, value: Math.min(v, d.target), target: d.target, earned: v >= d.target });
  }
  return out;
}

/** The longest run of consecutive dates in a set. */
export function longestRun(dates: Iterable<string>): number {
  const sorted = [...new Set(dates)].sort();
  let best = 0, run = 0, prev = "";
  for (const d of sorted) {
    const next = prev ? new Date(Date.parse(`${prev}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : "";
    run = d === next ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** The badge closest to earning (most progress, not earned), to nudge toward. */
export function nextBadge(list: Badge[]): Badge | null {
  return [...list].filter((b) => !b.earned && b.value > 0).sort((a, b) => b.value / b.target - a.value / a.target)[0] ?? null;
}
