"use client";

import { useEffect } from "react";
import { reportError } from "@/components/error-reporter";
import { isNetworkError } from "@/lib/error-ignore";

/** Errors that a fresh page load fixes: a new version was deployed while the page was open. */
export function isStaleDeployError(error: unknown) {
  const msg = String((error as { message?: string })?.message ?? error ?? "").toLowerCase();
  return msg.includes("failed to find server action") || (msg.includes("server action") && msg.includes("not found")) || msg.includes("chunkloaderror") || msg.includes("loading chunk") || msg.includes("failed to fetch dynamically imported module");
}

/**
 * The connection dropped while loading a screen or saving ("Failed to fetch" in Chrome, "Load failed" in Safari,
 * "network error"): not a bug, and the screen comes back once the phone is online.
 */
export { isNetworkError } from "@/lib/error-ignore";

/**
 * Reload once (per page) when the error came from an outdated version of the app; try again by itself when the
 * connection comes back after a network error. Only real bugs go to the error log.
 */
function useAutoRecover(error: unknown, retry: () => void) {
  useEffect(() => {
    if (!isNetworkError(error)) return;
    const again = () => { if (navigator.onLine) retry(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    const timer = window.setTimeout(again, 4000);
    return () => { window.removeEventListener("online", again); document.removeEventListener("visibilitychange", again); window.clearTimeout(timer); };
  }, [error, retry]);
  useEffect(() => {
    console.error(error);
    // A new version deployed mid-session, or a dropped connection, isn't a bug; anything else goes to the error log.
    if (!isStaleDeployError(error) && !isNetworkError(error)) reportError(error);
    if (!isStaleDeployError(error)) return;
    try {
      const key = `hearth:auto-reload:${location.pathname}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    location.reload();
  }, [error]);
}

const digestOf = (error: unknown) => (error && typeof error === "object" && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "");

/** In-app error screen (styled with the app's tokens). */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useAutoRecover(error, retry);
  const digest = digestOf(error);
  const offline = isNetworkError(error);
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center" role="alert">
      <p className="text-[22px] font-semibold tracking-[-0.03em]">{offline ? "The connection dropped" : "Something went wrong"}</p>
      <p className="text-sm text-fg-muted">
        {offline ? "Daybeat couldn't reach the internet. It tries again by itself when you're back online." : isStaleDeployError(error) ? "Daybeat was just updated. Reloading usually fixes this." : "This screen hit a problem. Try again, or reload the app."}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button className="pressable h-11 rounded-full bg-fg px-5 text-[15px] font-medium text-bg" onClick={() => retry()}>Try again</button>
        <button className="pressable h-11 rounded-full bg-surface-2 px-5 text-[15px] font-medium" onClick={() => location.reload()}>Reload</button>
        {/* A full page load on purpose: it drops broken client state from an outdated version. */}
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
        <button className="pressable h-11 rounded-full px-5 text-[15px] text-fg-muted underline" onClick={() => location.assign("/")}>Home</button>
      </div>
      {digest ? <p className="mt-4 font-mono text-[12px] text-fg-muted">Reference: {digest}</p> : null}
    </div>
  );
}

/** Root-level fallback: renders its own document with inline styles (no app CSS here). */
export function GlobalErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useAutoRecover(error, retry);
  const digest = digestOf(error);
  const btn = { height: 44, padding: "0 20px", borderRadius: 999, border: 0, fontSize: 15, fontWeight: 500, cursor: "pointer" } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", background: "#fbfbfa", color: "#0d0d0c" }}>
        <main role="alert" style={{ maxWidth: 360, margin: "0 auto", padding: "80px 16px", textAlign: "center" }}>
          <p style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>{isNetworkError(error) ? "The connection dropped" : "Something went wrong"}</p>
          <p style={{ color: "#6e6d68", fontSize: 14 }}>
            {isNetworkError(error) ? "Daybeat couldn't reach the internet. It tries again by itself when you're back online." : isStaleDeployError(error) ? "Daybeat was just updated. Reloading usually fixes this." : "The app hit a problem. Try again, or reload."}
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 16 }}>
            <button style={{ ...btn, background: "#0d0d0c", color: "#fbfbfa" }} onClick={() => retry()}>Try again</button>
            <button style={{ ...btn, background: "#f3f3f1", color: "#0d0d0c" }} onClick={() => location.reload()}>Reload</button>
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <button style={{ ...btn, background: "transparent", color: "#6e6d68", textDecoration: "underline" }} onClick={() => location.assign("/")}>Home</button>
          </div>
          {digest ? <p style={{ marginTop: 24, fontFamily: "monospace", fontSize: 12, color: "#6e6d68" }}>Reference: {digest}</p> : null}
        </main>
      </body>
    </html>
  );
}
