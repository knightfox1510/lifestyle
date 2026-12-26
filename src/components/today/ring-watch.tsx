"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Confetti } from "@/components/today/celebrate";
import { haptic, useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import type { FeedbackKind } from "@/lib/feedback-kind";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} listeners.forEach((f) => f()); };

/** What the server render reads: "not known yet", so nothing is announced before this device's list is read. */
const UNKNOWN = "\u0000unknown";

const KIND: Record<string, FeedbackKind> = { water: "water", food: "food", meds: "dose", check: "checkin" };

/**
 * Small moments on Today: a ring that just filled gets a stamp and a buzz (once per ring per day,
 * on this device), and a week with every day closed gets confetti, once.
 */
export function RingWatch({ date, done, labels, perfectWeek }: { date: string; done: string[]; labels: Record<string, string>; perfectWeek: string | null }) {
  const t = useT();
  const { stamp } = useToast();
  const key = `hearth:rings:${date}`;
  // While hydrating, the server's value stands in for this device's list; it must not look like "nothing seen yet",
  // or every ring already full would be announced again on each app open.
  const raw = useSyncExternalStore(subscribe, () => read(key), () => UNKNOWN);
  const known = raw !== UNKNOWN;
  const seen = raw === null || !known ? null : raw.split(",").filter(Boolean);
  const fresh = seen === null ? [] : done.filter((k) => !seen.includes(k));
  const freshKey = fresh.join(",");
  useEffect(() => {
    if (!known) return;
    if (seen === null || freshKey) {
      // First look today: remember what's already full, without fanfare.
      if (seen !== null) {
        haptic([12, 40, 18]);
        for (const k of fresh) stamp(KIND[k] ?? "save", t("{ring} ring closed", { ring: labels[k] ?? k }));
      }
      save(key, done.join(","));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, freshKey, seen === null, known]);

  const wk = perfectWeek ? `hearth:perfect-week:${perfectWeek}` : "";
  const weekSeen = useSyncExternalStore(subscribe, () => (wk ? read(wk) : "1"), () => "1");
  const showWeek = Boolean(perfectWeek) && weekSeen === null;
  useEffect(() => {
    if (!showWeek) return;
    haptic([20, 60, 20, 60, 40]);
    const id = setTimeout(() => save(wk, "1"), 6000);
    return () => clearTimeout(id);
  }, [showWeek, wk]);
  if (!showWeek) return null;
  return (
    <>
      <Confetti seed={`week${perfectWeek}`} />
      <button type="button" onClick={() => save(wk, "1")} role="status" className="block w-full rounded-[22px] bg-ink px-4 py-3.5 text-left text-cream [animation:pop_.5s_cubic-bezier(.3,1.5,.5,1)_both]">
        <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-yellow">{t("A perfect week")}</span>
        <span className="font-display block text-[20px] leading-tight">{t("Seven days, every ring closed.")}</span>
      </button>
    </>
  );
}
