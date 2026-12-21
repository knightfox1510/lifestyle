/**
 * Only calendar hosts we expect are allowed. The server fetches whatever link
 * a person pastes, so an open allowlist would let someone aim it at internal
 * addresses (SSRF). Anything else is refused up front.
 */
const HOSTS = ["outlook.office365.com", "outlook.office.com", "outlook.live.com", "calendar.google.com"];

export function hostAllowed(host: string): boolean {
  const h = host.toLowerCase();
  return HOSTS.some((a) => h === a);
}

/** Accepts https:// or webcal:// links; returns a clean https URL or null. */
export function normalizeFeedUrl(input: string): string | null {
  let raw = input.trim();
  if (!raw || raw.length > 2000) return null;
  if (/^webcals?:\/\//i.test(raw)) raw = raw.replace(/^webcals?:\/\//i, "https://");
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  if (!hostAllowed(u.hostname)) return null;
  // Outlook's "HTML" link shows the calendar page; the .ics link is what we need.
  if (/\.html?$/i.test(u.pathname)) return null;
  return u.toString();
}
