"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Play, Trophy, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import { PhotoCompare } from "@/components/body/photo-compare";
import { MUSCLE_LABEL } from "@/modules/body/muscles";
import type { Slide } from "@/modules/body/story";

const MS = 5500;
const TONE: Record<Slide["kind"], string> = {
  intro: "bg-lilac text-ink",
  weight: "bg-blue text-cream",
  lifting: "bg-green text-cream",
  records: "bg-yellow text-ink",
  protein: "bg-orange text-ink",
  photos: "bg-ink text-cream",
  next: "bg-ink text-cream",
};

function Spark({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
  const d = points.map((v, i) => `${(i / (points.length - 1)) * 280 + 10},${90 - ((v - lo) / span) * 70}`).join(" L");
  return (
    <svg viewBox="0 0 300 100" className="mt-6 h-28 w-full" aria-hidden>
      <path d={`M${d}`} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" className="[animation:line-draw_1.4s_ease-out_both]" />
    </svg>
  );
}

/**
 * "Play my month": full-screen cards, one after another like a story. Tap the right side for next,
 * the left for back, hold to pause. Private: nothing here is shared or sent anywhere.
 */
export function MonthStory({ slides, monthName, headline, photos }: { slides: Slide[]; monthName: string; headline: string; photos: { before: { url: string; label: string }; after: { url: string; label: string } } | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const held = useRef(0);
  const shown = slides.filter((s) => s.kind !== "photos" || photos);
  const last = shown.length - 1;

  useEffect(() => {
    if (!open || paused) return;
    const id = setTimeout(() => (i < last ? setI(i + 1) : setOpen(false)), MS);
    return () => clearTimeout(id);
  }, [open, paused, i, last]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowRight") setI((n) => Math.min(last, n + 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [open, last]);

  const s = shown[i];
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;
  const body = (x: Slide) => {
    switch (x.kind) {
      case "intro":
        return (<><p className="text-[14px] font-semibold uppercase tracking-[0.08em] opacity-70">{monthName}</p><p className="font-display mt-3 text-[52px] leading-[0.95]">{headline}<span className="text-orange">.</span></p><p className="mt-6 text-[15px] opacity-75">{t("Your month, in a few cards.")}</p></>);
      case "weight":
        return (<><p className="text-[14px] font-semibold uppercase tracking-[0.08em] opacity-75">{t("Weight")}</p><p className="font-display mt-3 text-[88px] leading-none tabular-nums">{signed(x.change)}<span className="text-[28px]"> kg</span></p><p className="mt-3 text-[17px] opacity-85">{t("{start} → {end} kg", { start: x.start, end: x.end })}</p><Spark points={x.points} />{x.lean !== null ? <p className="mt-2 text-[15px] opacity-85">{t("Lean mass {n} kg", { n: signed(x.lean) })}</p> : null}{x.waist !== null ? <p className="text-[15px] opacity-85">{t("Waist {n} cm", { n: signed(x.waist) })}</p> : null}</>);
      case "lifting":
        return (<><p className="text-[14px] font-semibold uppercase tracking-[0.08em] opacity-75">{t("Lifting")}</p><p className="font-display mt-3 text-[80px] leading-none tabular-nums">{x.tonnes}<span className="text-[28px]"> t</span></p><p className="mt-2 text-[17px] opacity-85">{t("moved over {days} days and {sets} sets", { days: x.days, sets: x.sets })}</p>{x.top ? <p className="mt-8 text-[17px]">{t("Most trained")}: <b className="font-display text-[26px]">{t(MUSCLE_LABEL[x.top])}</b> <span className="opacity-75">· {t("{n} sets", { n: x.topSets })}</span></p> : null}</>);
      case "records":
        return (<><span className="grid size-20 place-items-center rounded-full bg-ink text-yellow [animation:pop_.6s_cubic-bezier(.3,1.5,.5,1)_both]"><Trophy className="size-10" aria-hidden /></span><p className="font-display mt-6 text-[64px] leading-none">{x.count}</p><p className="mt-1 text-[20px] font-semibold">{x.count === 1 ? t("new personal best") : t("new personal bests")}</p>{x.best ? <p className="mt-6 text-[17px]">{t("Biggest jump: {name}, up {gain} kg to {kg} kg", { name: x.best.exercise, gain: x.best.gain, kg: x.best.e1rm })}</p> : null}</>);
      case "protein":
        return (<><p className="text-[14px] font-semibold uppercase tracking-[0.08em] opacity-75">{t("Protein")}</p><p className="font-display mt-3 text-[80px] leading-none tabular-nums">{x.avgProtein}<span className="text-[28px]"> g</span></p><p className="mt-2 text-[17px]">{t("a day on average, over {n} logged days", { n: x.loggedDays })}</p>{x.hitDays !== null && x.target ? (<><div className="mt-8 flex flex-wrap gap-1.5" aria-hidden>{Array.from({ length: x.loggedDays }, (_, k) => <span key={k} className={cx("size-4 rounded-full", k < x.hitDays! ? "bg-ink" : "bg-ink/20")} style={{ animation: `pop .4s ${k * 30}ms both` }} />)}</div><p className="mt-3 text-[17px]">{t("{hit} of {n} days hit {g} g", { hit: x.hitDays, n: x.loggedDays, g: x.target })}</p></>) : null}</>);
      case "photos":
        return photos ? (<><p className="mb-4 text-[14px] font-semibold uppercase tracking-[0.08em] opacity-75">{t("Start and end of the month")}</p><div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}><PhotoCompare before={photos.before} after={photos.after} /></div></>) : null;
      case "next":
        return (<><p className="text-[14px] font-semibold uppercase tracking-[0.08em] text-yellow">{t("Next month")}</p><ul className="mt-5 space-y-4 text-[22px] leading-snug">{x.light.length ? <li>{t("Give {list} more work: about 10 hard sets a week each.", { list: x.light.map((m) => t(MUSCLE_LABEL[m]).toLowerCase()).join(", ") })}</li> : null}{x.proteinShort ? <li>{t("Hit your protein on more days: it's what keeps the muscle while the fat goes.")}</li> : null}{!x.light.length && !x.proteinShort ? <li>{t("Keep doing exactly this.")}</li> : null}<li className="opacity-75">{t("Weigh in a few mornings a week, and lift.")}</li></ul></>);
    }
  };

  return (
    <>
      <button type="button" onClick={() => { setI(0); setOpen(true); }} className="pressable flex w-full items-center gap-3 rounded-[22px] bg-ink px-4 py-3.5 text-left text-cream">
        <span className="grid size-10 place-items-center rounded-full bg-yellow text-ink"><Play className="size-5 translate-x-px" aria-hidden /></span>
        <span><span className="block text-[15px] font-semibold">{t("Play my month")}</span><span className="block text-[12px] opacity-70">{t("{n} cards · private to you", { n: shown.length })}</span></span>
      </button>
      {open && s
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t("Play my month")}
              className={cx("fixed inset-0 z-[70] flex flex-col px-6 pb-10 pt-4 transition-colors duration-500", TONE[s.kind])}
              onPointerDown={() => { held.current = Date.now(); setPaused(true); }}
              onPointerUp={(e) => {
                setPaused(false);
                if (Date.now() - held.current > 350) return; // a hold pauses; it isn't a tap
                const left = e.clientX < window.innerWidth / 3;
                if (left) setI(Math.max(0, i - 1));
                else if (i < last) setI(i + 1);
                else setOpen(false);
              }}
            >
              <div className="flex gap-1" aria-hidden>
                {shown.map((_, k) => (
                  <span key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-current/25">
                    <span className="block h-full origin-left bg-current" style={k < i ? { transform: "scaleX(1)" } : k === i ? { animation: `story-bar ${MS}ms linear forwards`, animationPlayState: paused ? "paused" : "running" } : { transform: "scaleX(0)" }} />
                  </span>
                ))}
              </div>
              <div className="mt-3 flex justify-end">
                <button type="button" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={() => setOpen(false)} aria-label={t("Close")} className="grid size-10 place-items-center rounded-full bg-current/10"><X className="size-5" aria-hidden /></button>
              </div>
              <div key={i} className="flex flex-1 flex-col justify-center [animation:rise-in_.5s_ease-out_both]" aria-live="polite">{body(s)}</div>
              <p className="text-center text-[12px] opacity-60">{t("Tap for next · hold to pause")}</p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
