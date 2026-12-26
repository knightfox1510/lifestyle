/**
 * "Settings → Sharing → Water intake" in a message becomes a link to that settings page. The names are the ones on
 * the Settings home; the first step after "Settings →" picks the page. Pure; unit-tested.
 */
export const SETTINGS_PAGES: Record<string, string> = {
  "Profile & language": "/settings/profile",
  "Look & theme": "/settings/look",
  Features: "/settings/features",
  "Work calendar": "/settings/calendar",
  Notifications: "/settings/notifications",
  "Phone alarms & widgets": "/settings/widgets",
  "Supplement times": "/settings/times",
  Household: "/settings/household",
  Sharing: "/settings/sharing",
  AI: "/settings/ai",
  "Daybeat Plus": "/settings/plus",
  "Privacy & data": "/settings/privacy",
};

// Longest names first, so "AI" doesn't win over a longer name starting the same way.
const NAMES = Object.keys(SETTINGS_PAGES).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&"));
const RE = new RegExp(`Settings → (${NAMES.join("|")})((?: → [^.,;()→\\n]+?)*)(?=[.,;()\\n]|$| or | and | then | to | in )`, "g");

export type Piece = { text: string; href?: string };

/** Splits text into plain pieces and settings links. */
export function splitSettingsPaths(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i) });
    out.push({ text: m[0], href: SETTINGS_PAGES[m[1]] });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
