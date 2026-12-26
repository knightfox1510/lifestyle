import type { WidgetSize } from "@/lib/types";

/** Home-screen widgets. `module` ties a widget to a feature module (hidden when the module is off). */
export type WidgetDef = {
  key: string;
  name: string;
  description: string;
  module: string | null;
  defaultSize: WidgetSize;
};

export const WIDGETS: WidgetDef[] = [
  { key: "core.getting_started", name: "Getting started", description: "A short setup checklist; disappears when done.", module: null, defaultSize: "lg" },
  { key: "core.today", name: "Today", description: "Date, greeting and who's viewing.", module: null, defaultSize: "lg" },
  { key: "medical_records.quick_log", name: "Quick health log", description: "Log a cold, symptom or medicine in two taps.", module: "medical_records", defaultSize: "md" },
  { key: "medical_records.timeline", name: "Recent health timeline", description: "Latest entries and current medicines.", module: "medical_records", defaultSize: "md" },
  { key: "medicines.today", name: "Medicines due", description: "Today's doses with one-tap Take.", module: "medicines", defaultSize: "md" },
  { key: "supplements.today", name: "Supplement checklist", description: "Tick off today's stack.", module: "supplements", defaultSize: "md" },
  { key: "bladder_diary.quick", name: "Bladder quick log", description: "One tap for leak, urge, bathroom or a glass of water.", module: "bladder_diary", defaultSize: "md" },
  { key: "checkin.today", name: "Daily check-in", description: "Sleep, mood, energy and stress.", module: "checkin", defaultSize: "md" },
  { key: "habits.today", name: "Today's habits", description: "Tick off today's habits.", module: "habits", defaultSize: "md" },
  { key: "pelvic_floor.today", name: "Pelvic floor", description: "Today's sessions and streak.", module: "pelvic_floor", defaultSize: "sm" },
  { key: "groceries.list", name: "Grocery list", description: "What's left to buy, with quick add.", module: "groceries", defaultSize: "md" },
  { key: "core.quick_log", name: "Quick log (type or speak)", description: "One sentence logs food, drinks, bladder events and weight.", module: null, defaultSize: "md" },
  { key: "core.water", name: "Water", description: "Today's water against your target, with +250 / +500 ml buttons.", module: null, defaultSize: "sm" },
  { key: "food_diary.today", name: "Calories today", description: "Calories and macros against your goals.", module: "food_diary", defaultSize: "md" },
  { key: "body_recomp.weight", name: "Weight", description: "Latest weight, progress to target and a quick weigh-in.", module: "body_recomp", defaultSize: "sm" },
  { key: "pantry.expiring", name: "Expiring soon", description: "Pantry items to use up in the next 3 days.", module: "pantry", defaultSize: "md" },
  { key: "recipes.today", name: "Today's meal plan", description: "What's planned to cook today.", module: "recipes", defaultSize: "md" },
  { key: "medical_records.labs", name: "Blood work flags", description: "Latest lab values outside the reference range.", module: "medical_records", defaultSize: "md" },
  { key: "fitness.today", name: "Today's workout", description: "Scheduled classes with Done / Skipped.", module: "fitness", defaultSize: "md" },
  { key: "child.today", name: "Child today", description: "Feeds, sleep, nappies and the last medicine dose.", module: "child", defaultSize: "md" },
  { key: "core.meetings", name: "Meetings today", description: "Your work calendar, with notes on doses, lunch, water and workouts around it. Needs a connected calendar.", module: null, defaultSize: "md" },
  { key: "goals.next", name: "Goals: next steps", description: "The next step of each goal, one tap to tick, with how far up the mountain you are.", module: "goals", defaultSize: "md" },
  { key: "goals.plan", name: "Today's plan", description: "The tasks you've planned for today, in time order, with a shortcut to start a focus session.", module: "goals", defaultSize: "md" },
  { key: "chores.due", name: "Chores due", description: "Chores that are overdue or due today, and whose turn it is.", module: "chores", defaultSize: "md" },
  { key: "library.now", name: "Reading now", description: "What you're reading, how far through you are, and when you'll finish.", module: "library", defaultSize: "md" },
  { key: "core.coming_up", name: "Coming up", description: "Maintenance, document expiries and subscription renewals.", module: null, defaultSize: "md" },
  { key: "wearables.today", name: "Steps & sleep", description: "Latest steps, sleep and resting heart rate from your band.", module: "wearables", defaultSize: "sm" },
  { key: "watchlist.watching", name: "Watching now", description: "Your episode vs your partner's.", module: "watchlist", defaultSize: "md" },
  { key: "dining.order", name: "Order in tonight?", description: "One tap to AI takeout suggestions.", module: "dining", defaultSize: "sm" },
  { key: "travel.next", name: "Next trip", description: "Countdown and packing progress.", module: "travel", defaultSize: "md" },
  { key: "occasions.upcoming", name: "Upcoming occasions", description: "Birthdays and anniversaries in the next 30 days.", module: "occasions", defaultSize: "md" },
  { key: "core.ask_ai", name: "Ask AI", description: "Ask for a suggestion from Home.", module: null, defaultSize: "md" },
  { key: "core.household", name: "Household", description: "Members and what's shared.", module: null, defaultSize: "md" },
];

export const WIDGET_BY_KEY = Object.fromEntries(WIDGETS.map((w) => [w.key, w])) as Record<string, WidgetDef>;
export const DEFAULT_WIDGETS = [
  "core.getting_started",
  "core.meetings",
  "food_diary.today",
  "fitness.today",
  "bladder_diary.quick",
  "supplements.today",
  "checkin.today",
  "habits.today",
  "pelvic_floor.today",
  "body_recomp.weight",
  "groceries.list",
  "pantry.expiring",
  "recipes.today",
  "child.today",
  "core.coming_up",
  "occasions.upcoming",
  "travel.next",
  "watchlist.watching",
  "wearables.today",
  "dining.order",
  "medical_records.labs",
  "medical_records.quick_log",
  "core.ask_ai",
];

/** Headings for the widget area on Today, in the order they appear. */
export const WIDGET_GROUPS = ["Plan", "Health", "Food & home", "More"] as const;
export type WidgetGroup = (typeof WIDGET_GROUPS)[number];
const GROUP_OF: Record<string, WidgetGroup> = {
  "goals.next": "Plan", "goals.plan": "Plan", "core.meetings": "Plan", "chores.due": "Plan", "library.now": "Plan", "habits.today": "Plan", "core.coming_up": "Plan", "travel.next": "Plan", "occasions.upcoming": "Plan",
  "medical_records.quick_log": "Health", "medical_records.timeline": "Health", "medical_records.labs": "Health", "medicines.today": "Health", "supplements.today": "Health", "bladder_diary.quick": "Health", "checkin.today": "Health",
  "pelvic_floor.today": "Health", "body_recomp.weight": "Health", "fitness.today": "Health", "wearables.today": "Health", "child.today": "Health", "core.water": "Health",
  "food_diary.today": "Food & home", "pantry.expiring": "Food & home", "recipes.today": "Food & home", "groceries.list": "Food & home", "dining.order": "Food & home",
};
export const groupOf = (key: string): WidgetGroup => GROUP_OF[key] ?? "More";

/**
 * On a phone a card row is two halves: a small card with no small partner beside it would leave a gap, so it
 * takes the whole row instead. Order is kept.
 */
export function fillRows<W extends { size: WidgetSize }>(list: W[]): W[] {
  return list.map((w, i) => {
    if (w.size !== "sm") return w;
    // Where this card starts: count the half-columns before it in the current row.
    let col = 0;
    for (const x of list.slice(0, i)) col = x.size === "sm" && col === 0 ? 1 : 0;
    const startsRow = col === 0;
    const next = list[i + 1];
    return startsRow && (!next || next.size !== "sm") ? { ...w, size: "md" as WidgetSize } : w;
  });
}
