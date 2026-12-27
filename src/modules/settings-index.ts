/**
 * Every setting a person might look for, where it lives, and the words they might type. Drives "Find a setting"
 * on the Settings home. Pure; the page translates titles and hints.
 */
export type SettingEntry = { title: string; hint: string; href: string; words: string; module?: string };

export const SETTINGS_INDEX: SettingEntry[] = [
  { title: "Language", hint: "Profile & language", href: "/settings/profile", words: "hindi marathi english app language" },
  { title: "Display name", hint: "Profile & language", href: "/settings/profile", words: "name profile" },
  { title: "Timezone", hint: "Profile & language", href: "/settings/profile", words: "time zone travel" },
  { title: "Units", hint: "Profile & language", href: "/settings/profile", words: "kg lbs metric imperial cm" },
  { title: "Home view", hint: "Profile & language", href: "/settings/profile", words: "colour blocks bars today layout" },
  { title: "Light or dark", hint: "Look & theme", href: "/settings/look", words: "dark mode night theme" },
  { title: "Look", hint: "Look & theme", href: "/settings/look", words: "theme winter strength books garden ocean colours" },
  { title: "Festival skies", hint: "Look & theme", href: "/settings/look", words: "christmas diwali snow lanterns" },
  { title: "Features", hint: "On or off for you, or for everyone", href: "/settings/features", words: "hide menus modules simplify my features turn off household" },
  { title: "Work calendar", hint: "Connect Outlook", href: "/settings/calendar", words: "outlook meetings ics calendar" },
  { title: "Notifications", hint: "Reminders and push on this device", href: "/settings/notifications", words: "push reminders alerts" },
  { title: "Medicine reminders", hint: "Notifications", href: "/settings/notifications", words: "dose pill tablet reminder", module: "medicines" },
  { title: "Tell family if a dose is late", hint: "Notifications", href: "/settings/notifications", words: "missed dose partner alert caregiver", module: "medicines" },
  { title: "Hand my alarms to someone", hint: "Notifications", href: "/settings/notifications#handover", words: "unwell carer caregiver partner alarms", module: "medicines" },
  { title: "Quiet hours", hint: "Notifications", href: "/settings/notifications", words: "do not disturb night silence" },
  { title: "Water reminders", hint: "Notifications", href: "/settings/notifications", words: "drink water hydration" },
  { title: "Close your day", hint: "Notifications", href: "/settings/notifications", words: "evening nudge" },
  { title: "Emails", hint: "Notifications", href: "/settings/notifications", words: "email newsletter monthly recap" },
  { title: "Phone alarms & widgets", hint: "Alarms that ring on silent; widgets; band sync (Health Connect)", href: "/settings/widgets", words: "android alarm ring silent widget pair phone lock screen health connect zepp amazfit helio band steps sleep sync" },
  { title: "Supplement times", hint: "What morning, bedtime… mean for you", href: "/settings/times", words: "supplements timing schedule", module: "supplements" },
  { title: "Household", hint: "Members, invites, features", href: "/settings/household", words: "family partner invite members household name" },
  { title: "Invite partner", hint: "Household", href: "/settings/household", words: "add member join invite code" },
  { title: "Sharing", hint: "What your partner can see or edit", href: "/settings/sharing", words: "privacy partner access share" },
  { title: "AI", hint: "Plus or your own Gemini key, models", href: "/settings/ai", words: "gemini key model api ai budget" },
  { title: "AI usage", hint: "What AI cost this month", href: "/settings/ai-usage", words: "cost spend tokens usage" },
  { title: "Daybeat Plus", hint: "Your plan", href: "/settings/plus", words: "subscribe subscription upgrade cancel plan referral" },
  { title: "App lock", hint: "Privacy & data", href: "/settings/privacy", words: "pin fingerprint lock biometric" },
  { title: "Download my data", hint: "Privacy & data", href: "/settings/privacy", words: "export backup data" },
  { title: "Delete my account", hint: "Privacy & data", href: "/settings/privacy", words: "remove account close" },
  { title: "My targets", hint: "Health targets & schedules", href: "/targets", words: "goal weight food calories protein workouts water target" },
  { title: "Nutrition goals", hint: "Health targets & schedules", href: "/targets#food", words: "calories macros protein diet vegetarian avoid", module: "food_diary" },
  { title: "Medicines and dose times", hint: "Health targets & schedules", href: "/medicines/manage", words: "medicine time weekend cycle taper stock refill", module: "medicines" },
  { title: "Drinks and AI", hint: "Private log", href: "/private#ai", words: "alcohol drinks ai coach private", module: "private_log" },
  { title: "Sound & vibration", hint: "This device", href: "/settings#device", words: "tick haptic vibrate sound" },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, " ").replace(/\s+/g, " ").trim();

/** Every word typed matches the start of a word in the title, hint or keywords (translated title included). */
export function findSettings(q: string, entries: (SettingEntry & { shown?: string })[]): (SettingEntry & { shown?: string })[] {
  const words = norm(q).split(" ").filter(Boolean);
  if (!words.length) return [];
  return entries.filter((e) => {
    const hay = norm([e.title, e.shown ?? "", e.hint, e.words].join(" ")).split(" ");
    return words.every((w) => hay.some((h) => h.startsWith(w)));
  }).slice(0, 8);
}
