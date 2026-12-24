/**
 * Every feature module the app knows about. A household switches modules on
 * or off (household_modules); only modules with status "available" have
 * screens today, the rest are listed so the roadmap is visible in Settings.
 *
 * `scope` says where a module's data lives:
 *  - "personal": owned by one person, private unless shared (module_shares)
 *  - "household": visible to every household member
 *  - "mixed": both kinds of rows
 */
export type ModuleScope = "personal" | "household" | "mixed";
export type ModuleStatus = "available" | "planned";

export type ModuleDef = {
  key: string;
  name: string;
  description: string;
  /** The one map shared by the phone tabs, the sidebar, the Family hub and My features. */
  group: "Plan" | "Health" | "Food & kitchen" | "Home & family";
  scope: ModuleScope;
  status: ModuleStatus;
  phase: number;
  /** Health/intimate data: never shared unless the owner grants it. */
  sensitive?: boolean;
  /** Path of the module's main screen (available modules only). */
  href?: string;
  icon: string;
};

export const MODULES: ModuleDef[] = [
  { key: "goals", name: "Plan", description: "Goals for the year by life area, with milestones, a roadmap and a climb to the summit. Shared goals for you both.", group: "Plan", scope: "mixed", status: "available", phase: 6, href: "/plan", icon: "🏔️" },
  { key: "journal", name: "Journal", description: "A few words and a mood each day, and your year as a grid of coloured pixels. Private to you unless you share it.", group: "Plan", scope: "personal", status: "available", phase: 6, sensitive: true, href: "/journal", icon: "📓" },
  { key: "jars", name: "Savings jars", description: "Jars you fill towards something, with a pace and a fill date. You type the amounts: Daybeat never connects to a bank. Shared jars for you both.", group: "Plan", scope: "mixed", status: "available", phase: 6, href: "/jars", icon: "🫙" },
  { key: "library", name: "Library", description: "Books, courses and articles to get through: what you're reading, what's next, and what you finished this year.", group: "Plan", scope: "personal", status: "available", phase: 6, href: "/library", icon: "📚" },
  { key: "chores", name: "Chores", description: "Who does what around the house, with points so the load stays fair. Shared by everyone in the household.", group: "Home & family", scope: "household", status: "available", phase: 6, href: "/chores", icon: "🧹" },
  {
    key: "medical_records",
    name: "Medical records",
    description: "Medical history, hospital papers, blood work and a timeline of illnesses, surgeries and medicines. Used as context for AI suggestions.",
    group: "Health",
    scope: "personal",
    status: "available",
    phase: 0,
    sensitive: true,
    href: "/medical",
    icon: "🩺",
  },
  { key: "medicines", name: "Medicines", description: "Prescriptions, schedules, stock and refill alerts.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/medicines", sensitive: true, icon: "💊" },
  { key: "supplements", name: "Supplement stack", description: "Daily supplement checklist with adherence history.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/supplements", icon: "🧴" },
  { key: "bladder_diary", name: "Bladder diary", description: "Leaks, urgency, fluids and triggers with doctor-ready reports.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/bladder", sensitive: true, icon: "💧" },
  { key: "pelvic_floor", name: "Pelvic floor trainer", description: "Guided Kegel sessions and streaks.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/pelvic-floor", sensitive: true, icon: "🧘" },
  { key: "cycle", name: "Cycle tracker", description: "Periods, symptoms and predictions, with how the cycle affects the bladder.", group: "Health", scope: "personal", status: "available", phase: 5, href: "/cycle", sensitive: true, icon: "🌸" },
  { key: "private_log", name: "Private log", description: "Drinks, intimacy, solo sex, smoking and anything else you'd rather keep to yourself: counts and patterns, never shared or sent to AI unless you choose.", group: "Health", scope: "personal", status: "available", phase: 5, href: "/private", sensitive: true, icon: "🔒" },
  { key: "checkin", name: "Daily check-in", description: "Sleep, mood, energy and stress in 10 seconds.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/checkin", icon: "🌤️" },
  { key: "habits", name: "Habits", description: "Build and track daily habits.", group: "Health", scope: "personal", status: "available", phase: 1, href: "/habits", icon: "✅" },
  { key: "groceries", name: "Grocery list", description: "Shared, offline-ready grocery list.", group: "Food & kitchen", scope: "household", status: "available", phase: 1, href: "/groceries", icon: "🛒" },
  { key: "food_diary", name: "Food diary", description: "Meals, calories and macros against goals.", group: "Food & kitchen", scope: "personal", status: "available", phase: 2, href: "/food", icon: "🍽️" },
  { key: "body_recomp", name: "Body", description: "Weight, milestones and trends.", group: "Health", scope: "personal", status: "available", phase: 2, href: "/body", icon: "⚖️" },
  { key: "pantry", name: "Pantry & expiry", description: "Camera/receipt scanning with expiry estimates.", group: "Food & kitchen", scope: "household", status: "available", phase: 2, href: "/pantry", icon: "🥫" },
  { key: "recipes", name: "Recipes", description: "Your recipes, with ingredients that go straight to the grocery list. The week's meal plan is in Food → Week plan.", group: "Food & kitchen", scope: "household", status: "available", phase: 2, href: "/recipes", icon: "📖" },
  { key: "fitness", name: "Workouts", description: "Every workout: gym, yoga, classes, runs and walks, with a schedule, reminders and your year. Lifting sets count too.", group: "Health", scope: "personal", status: "available", phase: 3, href: "/fitness", icon: "🏋️" },
  { key: "child", name: "Child", description: "Feeds, naps, nappies, medicine doses, vaccinations and growth, shared by both parents.", group: "Home & family", scope: "household", status: "available", phase: 3, href: "/child", icon: "👶" },
  { key: "maintenance", name: "Home maintenance", description: "AC filters, RO service, insurance renewals.", group: "Home & family", scope: "household", status: "available", phase: 3, href: "/maintenance", icon: "🛠️" },
  { key: "documents", name: "Documents", description: "Passports, visas, IDs, insurance and warranties with expiry reminders.", group: "Home & family", scope: "mixed", status: "available", phase: 3, href: "/documents", icon: "🛂" },
  { key: "subscriptions", name: "Subscriptions", description: "Active household subscriptions and renewals.", group: "Home & family", scope: "household", status: "available", phase: 3, href: "/subscriptions", icon: "🔁" },
  { key: "wearables", name: "Steps & sleep", description: "Steps, sleep and heart rate from your band (Amazfit/Zepp via CSV or an automatic sync).", group: "Health", scope: "personal", status: "available", phase: 4, href: "/wearables", icon: "⌚" },
  { key: "watchlist", name: "Watchlist", description: "Shows, episodes and movie backlog.", group: "Home & family", scope: "household", status: "available", phase: 4, href: "/watchlist", icon: "🎬" },
  { key: "dining", name: "Eating out", description: "Go-to orders and AI 'what to order'.", group: "Food & kitchen", scope: "household", status: "available", phase: 4, href: "/dining", icon: "🍔" },
  { key: "travel", name: "Travel & packing", description: "Itineraries and reusable packing lists.", group: "Home & family", scope: "household", status: "available", phase: 4, href: "/travel", icon: "✈️" },
  { key: "occasions", name: "Occasions & gifts", description: "Birthdays, anniversaries and private gift ideas.", group: "Home & family", scope: "household", status: "available", phase: 4, href: "/occasions", icon: "🎁" },
];

export const MODULE_BY_KEY = Object.fromEntries(MODULES.map((m) => [m.key, m])) as Record<string, ModuleDef>;

export function isModuleKey(key: string): boolean {
  return key in MODULE_BY_KEY;
}

/** Modules whose data can be shared person-to-person. */
export const SHAREABLE_MODULES = MODULES.filter((m) => m.scope !== "household");

/**
 * Things that can be shared that aren't features of their own. Water lives
 * in the bladder diary's drinks log but is shared on its own, so a partner can
 * see and log your water without seeing your bladder diary.
 */
export const SHARE_ONLY: Pick<ModuleDef, "key" | "name" | "description" | "icon">[] = [
  { key: "water", name: "Water intake", description: "Water and other non-alcoholic drinks (the water ring on Today). Doesn't include the bladder diary.", icon: "💧" },
];
export const SHARE_NAME: Record<string, string> = { ...Object.fromEntries(MODULES.map((m) => [m.key, m.name])), ...Object.fromEntries(SHARE_ONLY.map((m) => [m.key, m.name])) };
