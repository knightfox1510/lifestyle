/**
 * Starter packs: pick what you're here for instead of thirty switches. Each pack is a set of
 * features; everything outside your packs is hidden for you (never deleted, never for your partner).
 * Pure.
 */

export type PackKey = "fitness" | "health" | "home" | "plan" | "family";
export type Pack = { key: PackKey; emoji: string; title: string; detail: string; modules: string[] };

export const PACKS: Pack[] = [
  { key: "fitness", emoji: "💪", title: "Fat loss and strength", detail: "Weight, food, protein, lifting, workouts, sleep and steps.", modules: ["body_recomp", "food_diary", "fitness", "wearables", "habits"] },
  { key: "health", emoji: "💊", title: "Health and medicines", detail: "Doses, supplements, records and labs, symptoms and cycles.", modules: ["medicines", "supplements", "medical_records", "bladder_diary", "pelvic_floor", "cycle", "wearables"] },
  { key: "home", emoji: "🏡", title: "Run the home", detail: "Groceries, pantry, recipes, chores, bills and savings.", modules: ["groceries", "pantry", "recipes", "food_diary", "chores", "jars", "subscriptions", "maintenance", "documents", "dining"] },
  { key: "plan", emoji: "🗺️", title: "Plan the year", detail: "Goals and steps, journal, books and habits.", modules: ["goals", "journal", "library", "habits", "jars"] },
  { key: "family", emoji: "👨‍👩‍👧", title: "Family and fun", detail: "Kids, birthdays, trips, shows and eating out.", modules: ["child", "occasions", "travel", "watchlist", "dining"] },
];

/** Always on, whatever the packs: the daily basics. */
export const ALWAYS = ["water", "checkin"];

/** The features to hide for these packs, out of those the household has on. */
export function hiddenFor(packs: PackKey[], available: string[]): string[] {
  const keep = new Set([...ALWAYS, ...PACKS.filter((p) => packs.includes(p.key)).flatMap((p) => p.modules)]);
  return available.filter((k) => !keep.has(k));
}

/** Which packs you have now: every feature of the pack (that the household has) is showing. */
export function currentPacks(hidden: Set<string>, available: string[]): PackKey[] {
  return PACKS.filter((p) => {
    const mine = p.modules.filter((m) => available.includes(m));
    return mine.length > 0 && mine.every((m) => !hidden.has(m));
  }).map((p) => p.key);
}

/** Which packs each setup step serves; a step listed for none is useful to everyone. */
const SETUP_FOR: Record<string, PackKey[]> = {
  basics: ["fitness"],
  goal: ["fitness"],
  protein: ["fitness", "home"],
  water: ["fitness", "health"],
  reminders: ["health", "fitness"],
  first_goal: ["plan"],
  partner: ["family", "home"],
  sharing: ["family", "home"],
};

/**
 * Setup steps in the order that fits what you came for: steps for the packs you picked first, then the rest,
 * each group keeping its usual order. With every pack (nothing picked) the order doesn't change.
 */
export function orderSetup<T extends { key: string }>(items: T[], packs: PackKey[]): T[] {
  if (!packs.length || packs.length === PACKS.length) return items;
  const fits = (i: T) => (SETUP_FOR[i.key] ?? []).some((p) => packs.includes(p));
  return [...items.filter(fits), ...items.filter((i) => !fits(i))];
}
