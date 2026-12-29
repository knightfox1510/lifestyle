/**
 * Runs before the page is made interactive, so the error log hears what goes wrong while it's being drawn
 * (a server/phone mismatch is raised then, before any component could be listening).
 */
import { reportError } from "@/lib/report-error";

window.addEventListener("error", (e) => {
  // Browser extensions and cross-origin scripts report "Script error." with no detail: skip those.
  if (!e.message || e.message === "Script error.") return;
  reportError(e.error ?? e.message);
});

window.addEventListener("unhandledrejection", (e) => {
  const m = String((e.reason as { message?: string })?.message ?? e.reason ?? "");
  // Being offline isn't a bug (the offline queue handles it).
  if (/fetch|network|load failed/i.test(m)) return;
  reportError(e.reason);
});
