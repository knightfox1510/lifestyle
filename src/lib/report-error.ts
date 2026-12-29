/** Sends an error from this browser to the app's error log (best effort, once per message per page view). */
import { ignorable } from "@/lib/error-ignore";

const sent = new Set<string>();

/**
 * Where it happened: the app and web versions, and whether the browser was translating the page (a common cause of
 * "server and phone don't match" errors). No page content.
 */
export function errorContext(o: { search: string; savedApp: string | null; build: string | null; translated: boolean; cachedByWorker: boolean }) {
  const app = new URLSearchParams(o.search).get("hearth_app") ?? o.savedApp;
  return `[${[app && /^\d+$/.test(app) ? `android app ${app}` : "browser", `web ${o.build || "local"}`, o.translated ? "page translated" : null, o.cachedByWorker ? "via service worker" : null].filter(Boolean).join(" · ")}]`;
}

function here() {
  try {
    return errorContext({
      search: location.search,
      savedApp: localStorage.getItem("hearth:apk-version"),
      build: process.env.NEXT_PUBLIC_BUILD ?? null,
      translated: /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className),
      cachedByWorker: Boolean(navigator.serviceWorker?.controller),
    });
  } catch {
    return "";
  }
}

export function reportError(error: unknown, extra?: { digest?: string }) {
  try {
    const e = error as { message?: string; stack?: string; digest?: string };
    const message = String(e?.message ?? error ?? "Unknown error");
    if (!message || sent.has(message) || sent.size > 20 || ignorable(message, e?.stack)) return;
    sent.add(message);
    void fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The context goes first, so it's never the part a long stack loses.
      body: JSON.stringify({ message, stack: `${here()}\n${e?.stack ?? ""}`.slice(0, 7900), digest: extra?.digest ?? e?.digest, path: location.pathname }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* ignore */
  }
}
