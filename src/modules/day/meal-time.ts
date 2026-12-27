/**
 * When a meal was probably eaten, for meals logged late. Logging breakfast at 11:40 usually means it was eaten
 * earlier, so a late log is placed at your usual time for that meal (from your own history, else a default) and
 * can be changed on Today. Pure.
 */
export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner";

/** The usual window for each meal (minutes from midnight) and the default time inside it. */
export const MEAL_WINDOW: Record<MealSlot, { from: number; to: number; usual: number }> = {
  breakfast: { from: 5 * 60, to: 11 * 60, usual: 8 * 60 + 30 },
  lunch: { from: 11 * 60 + 30, to: 16 * 60, usual: 13 * 60 + 15 },
  snack: { from: 15 * 60 + 30, to: 19 * 60 + 30, usual: 17 * 60 },
  dinner: { from: 18 * 60 + 30, to: 24 * 60, usual: 20 * 60 + 30 },
};

/** Your usual time for a meal: the median of past logs inside its window (rounded to 5 minutes); null with fewer than 3. */
export function usualTime(history: number[], slot: MealSlot): number | null {
  const w = MEAL_WINDOW[slot];
  const xs = history.filter((m) => m >= w.from && m < w.to).sort((a, b) => a - b);
  if (xs.length < 3) return null;
  const mid = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
  return Math.round(mid / 5) * 5;
}

/**
 * Where a meal logged now should go: null when it's logged inside its window (or after: dinner) or before it (a
 * plan); else the usual time. A snack is "other" food often, so only breakfast, lunch and snack move.
 */
export function lateMealAt(slot: string, now: number, usual: number | null): number | null {
  if (slot !== "breakfast" && slot !== "lunch" && slot !== "snack") return null;
  const w = MEAL_WINDOW[slot];
  if (now < w.to + 30) return null;
  return usual ?? w.usual;
}

export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
