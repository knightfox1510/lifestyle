"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Body3D, type Body3DColors, type Figure as FigureKind } from "@/components/body/body-3d";
import { MUSCLES, MUSCLE_LABEL, weeklyBand, type Muscle } from "@/modules/body/muscles";
import { BACK, FRONT, HEAD, outline } from "@/components/body/anatomy";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

const BAND_FILL = {
  none: "var(--bm-muscle)",
  low: "color-mix(in oklab, var(--lilac) 50%, var(--bm-muscle))",
  some: "var(--lilac)",
  good: "var(--green)",
  high: "var(--blue)",
} as const;
const BAND_LABEL = { none: "Not trained", low: "A little", some: "Some", good: "Growth zone", high: "A lot" } as const;
const BODY = outline();

/** Theme colours as plain hex for the 3D view (it can't read CSS variables or color-mix). */
export function readColors(): Body3DColors {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
  const hex = (h: string) => { const x = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.length === 3 ? x[i / 2] + x[i / 2] : x.slice(i, i + 2), 16)); };
  const mix = (a: string, b: string, t: number) => "#" + hex(a).map((c, i) => Math.round(c * t + hex(b)[i] * (1 - t)).toString(16).padStart(2, "0")).join("");
  const muscle = v("--bm-muscle", "#e2d3b6");
  const lilac = v("--lilac", "#b9a4e4");
  return { skin: v("--bm-skin", "#f1e6d0"), muscle, line: v("--bm-line", "#14120f"), low: mix(lilac, muscle, 0.5), some: lilac, good: v("--green", "#1f7a63"), high: v("--blue", "#2a78d6"), pick: v("--yellow", "#f6c453") };
}
const PUSH: Muscle[] = ["chest", "shoulders", "triceps"];
const PULL: Muscle[] = ["lats", "upper_back", "biceps", "traps"];
const UPPER: Muscle[] = ["chest", "shoulders", "triceps", "biceps", "forearms", "lats", "upper_back", "traps", "abs", "obliques", "lower_back"];
const LOWER: Muscle[] = ["quads", "hamstrings", "glutes", "calves"];

function Figure({ shapes, perWeek, selected, onPick, t, label }: { shapes: [Muscle, string][]; perWeek: Record<Muscle, number>; selected: Muscle | null; onPick: (m: Muscle) => void; t: (k: string, v?: Record<string, string | number>) => string; label: string }) {
  return (
    <svg viewBox="0 0 200 400" className="h-full w-full overflow-visible" role="group" aria-label={label}>
      <ellipse cx="100" cy="391" rx="66" ry="9" fill="url(#bm-plinth)" />
      <path d={BODY} fill="url(#bm-skin)" stroke="var(--bm-line)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d={HEAD} fill="url(#bm-skin)" stroke="var(--bm-line)" strokeWidth="2.2" />
      {[1, -1].map((side) => (
        <g key={side} transform={side < 0 ? "translate(200 0) scale(-1 1)" : undefined}>
          {shapes.map(([m, d]) => {
            const band = weeklyBand(perWeek[m]);
            const on = selected === m;
            return (
              <g
                key={m}
                role="button"
                tabIndex={side > 0 ? 0 : -1}
                aria-pressed={on}
                aria-label={`${t(MUSCLE_LABEL[m])}: ${t(BAND_LABEL[band])}`}
                onClick={() => onPick(m)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(m))}
                className="cursor-pointer outline-none"
              >
                <path d={d} fill={BAND_FILL[band]} stroke="var(--bm-line)" strokeWidth={on ? 2.6 : 1.3} strokeLinejoin="round" style={{ transition: "fill .5s, stroke-width .2s" }} className={on ? "[animation:bm-pulse_1.4s_ease-in-out_infinite]" : undefined} />
                <path d={d} fill="url(#bm-shine)" pointerEvents="none" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function Split({ left, right, a, b }: { left: string; right: string; a: number; b: number }) {
  const total = a + b;
  const pa = total ? Math.round((a / total) * 100) : 50;
  return (
    <div>
      <div className="flex justify-between text-[12px] font-semibold"><span>{left} <span className="tabular-nums opacity-70">{Math.round(a)}</span></span><span><span className="tabular-nums opacity-70">{Math.round(b)}</span> {right}</span></div>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <span className="block h-full origin-left bg-blue [animation:grow-x_.8s_cubic-bezier(.3,.8,.3,1)_both]" style={{ width: total ? `${pa}%` : "0%" }} />
        <span className="block h-full flex-1 bg-lilac" style={{ opacity: total ? 1 : 0 }} />
      </div>
    </div>
  );
}

/**
 * The body map: a hand-drawn figure on a turntable (drag it, or tap "Turn around") with each
 * muscle coloured by hard sets a week, the muscles ranked beside it, and push/pull and
 * upper/lower balance underneath. Tap a muscle (on the figure or in the list) to pick it.
 */
const FIGURE_KEY = "hearth.bodymap.figure";
const figureListeners = new Set<() => void>();
const subscribeFigure = (fn: () => void) => {
  figureListeners.add(fn);
  window.addEventListener("storage", fn);
  return () => { figureListeners.delete(fn); window.removeEventListener("storage", fn); };
};
const savedFigure = (): FigureKind | null => {
  try { const v = localStorage.getItem(FIGURE_KEY); return v === "male" || v === "female" ? v : null; } catch { return null; }
};

/** Light or dark, and whichever theme is picked: the 3D view repaints with it. */
export function useBodyColors() {
  const [colors, setColors] = useState<Body3DColors | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => setColors(readColors());
    read();
    mq.addEventListener("change", read);
    window.addEventListener("hearth-theme", read);
    return () => { mq.removeEventListener("change", read); window.removeEventListener("hearth-theme", read); };
  }, []);
  return colors;
}

/** The 3D figure to show: the one picked on this device, else by the medical profile's sex. */
export function useFigure(sex?: "female" | "male" | "other" | null): FigureKind {
  return useSyncExternalStore(subscribeFigure, savedFigure, () => null) ?? (sex === "female" ? "female" : "male");
}

export function BodyMap({ sets, weeks = 4, footer, sex, records = [] }: { sets: Record<Muscle, number>; weeks?: number; footer?: ReactNode; sex?: "female" | "male" | "other" | null; /** Muscles with a fresh personal best: they glow. */ records?: Muscle[] }) {
  const t = useT();
  // The 3D figure: from the medical profile's sex unless you've picked one on this device.
  const figure = useFigure(sex);
  const chooseFigure = (f: FigureKind) => {
    if (f === figure) return;
    setThree(null);
    try { localStorage.setItem(FIGURE_KEY, f); } catch {}
    figureListeners.forEach((fn) => fn());
  };
  const [angle, setAngle] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<Muscle | null>(null);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  // The real 3D figure loads after the page; until then (or without WebGL) the drawn figure flips instead.
  const [three, setThree] = useState<boolean | null>(null);
  const [turns, setTurns] = useState(0);
  const colors = useBodyColors();
  const perWeek = Object.fromEntries(MUSCLES.map((m) => [m, Math.round((sets[m] / weeks) * 10) / 10])) as Record<Muscle, number>;
  const back = Math.abs((((angle % 360) + 360) % 360) - 180) < 90;
  const ranked = [...MUSCLES].sort((a, b) => perWeek[b] - perWeek[a]);
  const top = Math.max(20, ...ranked.map((m) => perWeek[m]));
  const sum = (ms: Muscle[]) => ms.reduce((n, m) => n + sets[m], 0);
  const backMuscles = new Set(BACK.map(([m]) => m));
  const frontMuscles = new Set(FRONT.map(([m]) => m));
  const pick = (m: Muscle, turn = false) => {
    if (drag.current?.moved) return;
    setSelected((s) => (s === m ? null : m));
    // Picked from the list: turn the drawn figure so the muscle faces you.
    if (turn && !three) {
      const wantBack = backMuscles.has(m) && !frontMuscles.has(m);
      const wantFront = frontMuscles.has(m) && !backMuscles.has(m);
      if ((wantBack && !back) || (wantFront && back)) setAngle((a) => Math.round(a / 180) * 180 + 180);
    }
  };
  const snap = () => setAngle((a) => Math.round(a / 180) * 180);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-3">
        <div
          className="relative h-[330px] touch-pan-y select-none rounded-[20px]"
          style={{ perspective: "1000px", background: "radial-gradient(70% 60% at 50% 40%, color-mix(in oklab, var(--yellow) 22%, transparent), transparent 70%)" }}
          onPointerDown={(e) => { if (three) return; drag.current = { x: e.clientX, from: angle, moved: false }; setDragging(true); }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const dx = e.clientX - drag.current.x;
            if (Math.abs(dx) > 4) drag.current.moved = true;
            setAngle(drag.current.from + dx * 0.9);
          }}
          onPointerUp={() => { snap(); setDragging(false); setTimeout(() => (drag.current = null), 0); }}
          onPointerLeave={() => { if (drag.current) { snap(); setDragging(false); drag.current = null; } }}
        >
          <svg width="0" height="0" className="absolute" aria-hidden>
            <defs>
              <linearGradient id="bm-skin" x1="0" x2="1">
                <stop offset="0" stopColor="color-mix(in oklab, var(--bm-skin) 80%, white)" />
                <stop offset=".5" stopColor="var(--bm-skin)" />
                <stop offset="1" stopColor="color-mix(in oklab, var(--bm-skin) 82%, black)" />
              </linearGradient>
              <radialGradient id="bm-shine" cx=".3" cy=".25" r=".9">
                <stop offset="0" stopColor="white" stopOpacity=".45" />
                <stop offset=".45" stopColor="white" stopOpacity="0" />
                <stop offset="1" stopColor="black" stopOpacity=".16" />
              </radialGradient>
              <radialGradient id="bm-plinth">
                <stop offset="0" stopColor="var(--fg)" stopOpacity=".22" />
                <stop offset="1" stopColor="var(--fg)" stopOpacity="0" />
              </radialGradient>
            </defs>
          </svg>
          {colors ? <div className={cx("absolute inset-0 transition-opacity duration-500", three ? "opacity-100" : "opacity-0")}><Body3D key={figure} figure={figure} records={records} perWeek={perWeek} selected={selected} onPick={(m) => setSelected((s) => (s === m ? null : m))} turn={turns} colors={colors} onReady={setThree} /></div> : null}
          <div className={cx("absolute inset-2 transition-opacity duration-500", three && "pointer-events-none opacity-0", !dragging && "[animation:bm-sway_8s_ease-in-out_infinite]")} style={{ transformStyle: "preserve-3d" }}>
            <div className="absolute inset-0" style={{ transformStyle: "preserve-3d", transform: `rotateY(${angle}deg)`, transition: dragging ? "none" : "transform .9s cubic-bezier(.3,1.25,.4,1)" } as CSSProperties}>
              <div className="absolute inset-0 [backface-visibility:hidden]">
                <Figure shapes={FRONT} perWeek={perWeek} selected={selected} onPick={pick} t={t} label={t("Front")} />
              </div>
              <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
                <Figure shapes={BACK} perWeek={perWeek} selected={selected} onPick={pick} t={t} label={t("Back")} />
              </div>
            </div>
          </div>
          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-surface/85 px-2 py-0.5 text-[12px] font-semibold shadow-[0_0_0_1px_var(--border)]">{three ? t("3D · drag to spin") : back ? t("Back") : t("Front")}</span>
          {three !== false ? (
            <div role="radiogroup" aria-label={t("Figure")} className="absolute bottom-2 left-1/2 flex -translate-x-1/2 rounded-full bg-surface/85 p-0.5 text-[12px] font-semibold shadow-[0_0_0_1px_var(--border)]">
              {(["male", "female"] as const).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={figure === f} onClick={() => chooseFigure(f)} className={cx("pressable rounded-full px-2.5 py-0.5", figure === f ? "bg-ink text-cream" : "text-fg-muted")}>
                  {f === "male" ? t("Male") : t("Female")}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <ol className="space-y-1" aria-label={t("Hard sets a week, by muscle")}>
          {ranked.slice(0, 9).map((m, i) => {
            const band = weeklyBand(perWeek[m]);
            const on = selected === m;
            return (
              <li key={m}>
                <button type="button" onClick={() => pick(m, true)} aria-pressed={on} className={cx("pressable w-full rounded-lg px-1.5 py-1 text-left transition-colors", on ? "bg-surface-2" : "hover:bg-surface-2/60")}>
                  <span className="flex items-baseline justify-between gap-2 text-[12px]">
                    <span className={cx("truncate", on && "font-semibold")}>{t(MUSCLE_LABEL[m])}{records.includes(m) ? <span title={t("New record")} aria-label={t("New record")}> 🏆</span> : null}</span>
                    <span className="shrink-0 tabular-nums text-fg-muted">{perWeek[m]}</span>
                  </span>
                  <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                    <span className="block h-full origin-left rounded-full [animation:grow-x_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ width: `${Math.max(perWeek[m] ? 4 : 0, (perWeek[m] / top) * 100)}%`, background: BAND_FILL[band], animationDelay: `${i * 50}ms` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="min-h-[2.5em] text-[13px]" aria-live="polite">
          {selected ? (
            <><b>{t(MUSCLE_LABEL[selected])}</b> · {t("{n} sets a week", { n: perWeek[selected] })} · <span className="text-fg-muted">{t(BAND_LABEL[weeklyBand(perWeek[selected])])}</span></>
          ) : (
            <span className="text-fg-muted">{three ? t("Tap a muscle. Drag the figure to spin it any way.") : t("Tap a muscle, or drag the figure to turn it.")}</span>
          )}
        </p>
        <button type="button" onClick={() => (three ? setTurns((n) => n + 1) : setAngle((a) => Math.round(a / 180) * 180 + 180))} className="pressable shrink-0 rounded-full bg-ink px-3.5 py-2 text-[13px] font-semibold text-cream">
          {t("Turn around")}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Split left={t("Push")} right={t("Pull")} a={sum(PUSH)} b={sum(PULL)} />
        <Split left={t("Upper")} right={t("Lower")} a={sum(UPPER)} b={sum(LOWER)} />
      </div>

      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg-muted" aria-label={t("Colour key: hard sets a week")}>
        {(["low", "some", "good", "high"] as const).map((b) => (
          <li key={b} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-[var(--bm-line)]/40" style={{ background: BAND_FILL[b] }} aria-hidden />{t(BAND_LABEL[b])} <span className="opacity-70">{b === "low" ? "1–3" : b === "some" ? "4–9" : b === "good" ? "10–20" : "20+"}</span></li>
        ))}
      </ul>
      {three ? (
        <p className="text-[11px] leading-snug text-fg-muted">
          {t("3D anatomy:")} <a className="underline" href="https://github.com/robin38n/human-muscle-rig" target="_blank" rel="noreferrer">human-muscle-rig</a> © Robin Neubauer, CC BY 4.0, {t("adapted from")} BodyParts3D © DBCLS.
        </p>
      ) : null}
      {footer}
    </div>
  );
}
