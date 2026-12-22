"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Trophy } from "lucide-react";
import { Confetti } from "@/components/today/celebrate";
import { haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import type { LiftRecord } from "@/app/(app)/body/strength-actions";

const EVENT = "hearth:record";

/** Announce a new personal best; the host on the page shows it. */
export function celebrateRecord(r: LiftRecord | undefined) {
  if (r) window.dispatchEvent(new CustomEvent<LiftRecord>(EVENT, { detail: r }));
}

/** The "New record" moment: confetti, a trophy and the numbers, for a few seconds (tap to close). */
export function RecordMomentHost() {
  const t = useT();
  const [shown, setShown] = useState<(LiftRecord & { n: number }) | null>(null);
  useEffect(() => {
    let n = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const on = (e: Event) => {
      const r = (e as CustomEvent<LiftRecord>).detail;
      setShown({ ...r, n: ++n });
      haptic([20, 60, 20, 60, 40]);
      clearTimeout(timer);
      timer = setTimeout(() => setShown(null), 4200);
    };
    window.addEventListener(EVENT, on);
    return () => { window.removeEventListener(EVENT, on); clearTimeout(timer); };
  }, []);
  if (!shown) return null;
  const gain = Math.round((shown.e1rm - shown.previous) * 10) / 10;
  // Portalled to the page body: inside an animated container "fixed" isn't fixed to the screen.
  return createPortal(
    <>
      <Confetti seed={`pr${shown.n}`} />
      <button
        type="button"
        onClick={() => setShown(null)}
        className="fixed inset-x-0 top-1/4 z-[60] mx-auto block w-[min(88vw,340px)] rounded-[26px] bg-ink p-5 text-center text-cream shadow-2xl [animation:pop_.5s_cubic-bezier(.3,1.5,.5,1)_both]"
        role="status"
        aria-live="assertive"
      >
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-yellow text-ink [animation:bm-pulse_1.4s_ease-in-out_infinite]"><Trophy className="size-7" aria-hidden /></span>
        <span className="mt-3 block text-[12px] font-semibold uppercase tracking-[0.08em] text-yellow">{t("New record")}</span>
        <span className="font-display mt-1 block text-[26px] leading-tight">{shown.exercise}</span>
        <span className="mt-1 block text-[14px] opacity-85">{t("{kg} kg × {reps}", { kg: shown.weight, reps: shown.reps })}</span>
        <span className="mt-2 block text-[13px] opacity-75">{t("Estimated 1RM {now} kg, up {gain} kg", { now: shown.e1rm, gain })}</span>
      </button>
    </>,
    document.body,
  );
}
