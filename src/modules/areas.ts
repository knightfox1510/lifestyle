/**
 * Related features shown together: a shortcut row at the top of each screen in
 * an area, so moving between them (plan → groceries → pantry; medicines ↔
 * supplements; bladder ↔ pelvic floor ↔ cycle) is one tap.
 */
export type AreaKey = "food" | "meds" | "pelvic" | "body" | "planner";
/** `module`: the feature that must be shown for the item to appear ("" = always). */
export type AreaItem = { href: string; label: string; module: string };

export const AREAS: Record<AreaKey, AreaItem[]> = {
  planner: [
    { href: "/plan", label: "Plan", module: "goals" },
    { href: "/journal", label: "Journal", module: "journal" },
    { href: "/jars", label: "Jars", module: "jars" },
    { href: "/library", label: "Library", module: "library" },
  ],
  food: [
    { href: "/food", label: "Diary", module: "food_diary" },
    { href: "/food/plan", label: "Week plan", module: "food_diary" },
    { href: "/groceries", label: "Groceries", module: "groceries" },
    { href: "/pantry", label: "Pantry", module: "pantry" },
    { href: "/recipes", label: "Recipes", module: "recipes" },
    { href: "/dining", label: "Eating out", module: "dining" },
  ],
  meds: [
    { href: "/medicines", label: "Medicines", module: "medicines" },
    { href: "/supplements", label: "Supplements", module: "supplements" },
    { href: "/medicines/checks", label: "Safety checks", module: "medicines" },
  ],
  pelvic: [
    { href: "/bladder", label: "Bladder diary", module: "bladder_diary" },
    { href: "/pelvic-floor", label: "Pelvic floor", module: "pelvic_floor" },
    { href: "/cycle", label: "Cycle", module: "cycle" },
  ],
  // Everything about your body lives under the Body tab; targets are reached from Plan and the avatar menu.
  body: [
    { href: "/my-body", label: "Overview", module: "" },
    { href: "/body", label: "Progress", module: "body_recomp" },
    { href: "/fitness", label: "Workouts", module: "fitness" },
    { href: "/wearables", label: "Steps & sleep", module: "wearables" },
    { href: "/body/plan", label: "Program", module: "body_recomp" },
  ],
};

/** The area item a path belongs to: the longest matching href wins (/food/plan beats /food). */
export function activeAreaHref(path: string, items: { href: string }[]) {
  return items
    .filter((i) => path === i.href || path.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;
}

/** Path prefixes for the phone tab bar, so "Health" / "Food" stay highlighted inside their features. */
export const TAB_MATCH = {
  plan: ["/plan", "/journal", "/jars", "/library"],
  body: ["/my-body", "/body", "/fitness", "/wearables", "/targets"],
  health: ["/health", "/medical", "/medicines", "/supplements", "/bladder", "/pelvic-floor", "/cycle", "/private", "/checkin", "/habits", "/routines"],
  food: ["/food", "/groceries", "/pantry", "/recipes", "/dining"],
  family: ["/me", "/us", "/child", "/chores", "/maintenance", "/occasions", "/watchlist", "/travel", "/documents", "/subscriptions", "/settings", "/digest", "/customize", "/notifications", "/badges", "/quiet", "/help"],
} as const;
