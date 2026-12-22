"use client";

import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";

const KEY = "hearth:visit:questions";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

/** Questions for the doctor: kept on this phone until you clear them, and printed with the summary. */
export function VisitQuestions() {
  const t = useT();
  const value = useSyncExternalStore(subscribe, read, () => "");
  const set = (v: string) => { try { localStorage.setItem(KEY, v); } catch {} listeners.forEach((f) => f()); };
  return (
    <div className="space-y-1">
      <textarea
        value={value}
        onChange={(e) => set(e.target.value)}
        maxLength={2000}
        className="min-h-24 w-full rounded-xl border border-border bg-transparent p-2 text-sm print:border-0"
        placeholder={t("Type anything you want to remember to ask…")}
        aria-label={t("My questions and notes")}
      />
      {value ? (
        <div className="flex justify-between text-[11px] text-fg-muted print:hidden">
          <span>{t("Saved on this phone.")}</span>
          <button type="button" className="underline" onClick={() => set("")}>{t("Clear")}</button>
        </div>
      ) : null}
    </div>
  );
}
