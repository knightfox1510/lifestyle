/** Only paths inside the app (never another site) after the consent screen. */
export function safeNext(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  return /^\/(?!\/)[A-Za-z0-9/_?=&.#-]*$/.test(s) && !s.startsWith("/consent") ? s : "/";
}
