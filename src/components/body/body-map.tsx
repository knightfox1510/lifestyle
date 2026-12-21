"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MUSCLE_LABEL, weeklyBand, type Muscle } from "@/modules/body/muscles";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

const BAND_FILL = {
  none: "var(--bm-base)",
  low: "color-mix(in oklab, var(--lilac) 55%, var(--bm-base))",
  some: "var(--lilac)",
  good: "var(--green)",
  high: "var(--orange)",
} as const;
const BAND_LABEL = { none: "Not trained", low: "A little", some: "Some", good: "Growth zone", high: "A lot" } as const;

type Shape = { m: Muscle; d?: string; e?: [number, number, number, number, number?] };
// Left half of the figure (viewBox 160 × 340, centre x = 80); the right half is mirrored.
const FRONT: Shape[] = [
  { m: "traps", d: "M72 48 Q62 54 52 58 Q62 61 74 56Z" },
  { m: "shoulders", e: [45, 67, 11, 12] },
  { m: "chest", d: "M78 62 Q62 59 54 70 Q52 87 63 93 Q74 95 78 88Z" },
  { m: "biceps", e: [40, 97, 7.5, 17, 10] },
  { m: "forearms", e: [31, 160, 6.5, 22, 8] },
  { m: "obliques", d: "M60 100 Q55 130 60 162 L67 162 Q65 130 67 102Z" },
  { m: "abs", d: "M70 100 h8.5 v16 h-8.5z M70 119 h8.5 v16 h-8.5z M70 138 h8.5 v15 h-8.5z M71 156 h7.5 v16 h-7.5z" },
  { m: "quads", d: "M57 198 Q51 230 59 259 Q70 264 76 257 Q80 228 78 199Z" },
  { m: "calves", e: [64, 293, 6.5, 21] },
];
const BACK: Shape[] = [
  { m: "upper_back", d: "M80 62 L64 66 Q60 84 69 97 L80 99Z" },
  { m: "traps", d: "M80 44 L62 58 L80 96Z" },
  { m: "shoulders", e: [45, 67, 11, 12] },
  { m: "lats", d: "M63 80 Q51 98 58 141 Q66 151 74 148 Q69 118 69 94Z" },
  { m: "lower_back", d: "M73 148 Q74 164 80 172 L80 138 Q75 140 73 148Z" },
  { m: "triceps", e: [38, 99, 7.5, 17, 10] },
  { m: "forearms", e: [31, 160, 6.5, 22, 8] },
  { m: "glutes", e: [67, 201, 14, 15] },
  { m: "hamstrings", d: "M57 216 Q53 241 61 261 Q72 265 77 258 Q80 237 78 216Z" },
  { m: "calves", e: [64, 290, 8.5, 22] },
];

function Silhouette() {
  return (
    <g fill="url(#bm-skin)">
      <ellipse cx="80" cy="25" rx="14" ry="17" />
      <rect x="73" y="38" width="14" height="14" rx="5" />
      <path d="M57 52 Q80 46 103 52 L118 62 Q112 110 106 170 Q110 188 108 202 L52 202 Q50 188 54 170 Q48 110 42 62Z" />
      {[1, -1].map((s) => (
        <g key={s} transform={s < 0 ? "translate(160 0) scale(-1 1)" : undefined}>
          <path d="M44 62 L32 140" stroke="url(#bm-skin)" strokeWidth="17" strokeLinecap="round" />
          <path d="M32 140 L25 208" stroke="url(#bm-skin)" strokeWidth="13" strokeLinecap="round" />
          <ellipse cx="24" cy="218" rx="6" ry="8" />
          <path d="M67 200 L65 262" stroke="url(#bm-skin)" strokeWidth="25" strokeLinecap="round" />
          <path d="M65 262 L64 322" stroke="url(#bm-skin)" strokeWidth="16" strokeLinecap="round" />
          <ellipse cx="62" cy="330" rx="9" ry="5" />
        </g>
      ))}
    </g>
  );
}

function Figure({ shapes, sets, weeks, selected, onPick, t }: { shapes: Shape[]; sets: Record<Muscle, number>; weeks: number; selected: Muscle | null; onPick: (m: Muscle) => void; t: (k: string) => string }) {
  const draw = (s: Shape, k: number, fill: string, extra?: Record<string, unknown>) =>
    s.e ? <ellipse key={k} cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} transform={s.e[4] ? `rotate(${s.e[4]} ${s.e[0]} ${s.e[1]})` : undefined} fill={fill} {...extra} /> : <path key={k} d={s.d} fill={fill} {...extra} />;
  return (
    <svg viewBox="0 0 160 340" className="h-full w-full overflow-visible">
      <ellipse cx="80" cy="334" rx="48" ry="6" fill="var(--fg)" opacity=".12" />
      <Silhouette />
      {[1, -1].map((side) => (
        <g key={side} transform={side < 0 ? "translate(160 0) scale(-1 1)" : undefined}>
          {shapes.map((s, k) => {
            const band = weeklyBand(sets[s.m] / weeks);
            const on = selected === s.m;
            return (
              <g key={k} role="button" tabIndex={side > 0 ? 0 : -1} aria-label={`${t(MUSCLE_LABEL[s.m])}: ${t(BAND_LABEL[band])}`} onClick={() => onPick(s.m)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onPick(s.m)} className="cursor-pointer outline-none">
                {draw(s, 0, BAND_FILL[band], { stroke: on ? "var(--fg)" : "color-mix(in oklab, var(--fg) 22%, transparent)", strokeWidth: on ? 1.6 : 0.6, style: { transition: "fill .5s, stroke-width .2s" } })}
                {draw(s, 1, "url(#bm-shine)", { pointerEvents: "none" })}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

/**
 * The body map: a figure that turns in 3D (drag it, or tap "Turn around"), with each muscle
 * coloured by how many hard sets it got per week. Tap a muscle to see its number.
 */
export function BodyMap({ sets, weeks = 4, footer }: { sets: Record<Muscle, number>; weeks?: number; footer?: ReactNode }) {
  const t = useT();
  const [angle, setAngle] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<Muscle | null>(null);
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const showingBack = Math.abs(((angle % 360) + 360) % 360 - 180) < 90;
  const pick = (m: Muscle) => {
    if (drag.current?.moved) return;
    setSelected((s) => (s === m ? null : m));
  };
  const per = selected ? Math.round((sets[selected] / weeks) * 10) / 10 : 0;
  return (
    <div className="space-y-3">
      <div
        className="relative mx-auto h-[300px] w-[200px] touch-pan-y select-none"
        style={{ perspective: "900px" }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, from: angle, moved: false }; setDragging(true); }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          if (Math.abs(dx) > 4) drag.current.moved = true;
          setAngle(drag.current.from + dx * 0.9);
        }}
        onPointerUp={() => { setAngle((a) => Math.round(a / 180) * 180); setDragging(false); setTimeout(() => (drag.current = null), 0); }}
        onPointerLeave={() => { if (drag.current) { setAngle((a) => Math.round(a / 180) * 180); setDragging(false); drag.current = null; } }}
      >
        <div className={cx("absolute inset-0", !dragging && "[animation:bm-sway_7s_ease-in-out_infinite]")} style={{ transformStyle: "preserve-3d" }}>
          <div className="absolute inset-0" style={{ transformStyle: "preserve-3d", transform: `rotateY(${angle}deg)`, transition: dragging ? "none" : "transform .8s cubic-bezier(.3,1.2,.4,1)" } as CSSProperties}>
            <svg width="0" height="0" className="absolute">
              <defs>
                <linearGradient id="bm-skin" x1="0" x2="1">
                  <stop offset="0" stopColor="color-mix(in oklab, var(--bm-base) 70%, white)" />
                  <stop offset=".55" stopColor="var(--bm-base)" />
                  <stop offset="1" stopColor="color-mix(in oklab, var(--bm-base) 75%, black)" />
                </linearGradient>
                <radialGradient id="bm-shine" cx=".35" cy=".3" r=".8">
                  <stop offset="0" stopColor="white" stopOpacity=".55" />
                  <stop offset=".5" stopColor="white" stopOpacity=".08" />
                  <stop offset="1" stopColor="black" stopOpacity=".18" />
                </radialGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 [backface-visibility:hidden]">
              <Figure shapes={FRONT} sets={sets} weeks={weeks} selected={selected} onPick={pick} t={t} />
            </div>
            <div className="absolute inset-0 [backface-visibility:hidden]" style={{ transform: "rotateY(180deg)" }}>
              <Figure shapes={BACK} sets={sets} weeks={weeks} selected={selected} onPick={pick} t={t} />
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="min-h-[2.5em] text-[13px]" aria-live="polite">
          {selected ? (
            <>
              <b>{t(MUSCLE_LABEL[selected])}</b> · {t("{n} sets a week", { n: per })} · <span className="text-fg-muted">{t(BAND_LABEL[weeklyBand(per)])}</span>
            </>
          ) : (
            <span className="text-fg-muted">{showingBack ? t("Back. Tap a muscle, or drag to turn.") : t("Front. Tap a muscle, or drag to turn.")}</span>
          )}
        </p>
        <button type="button" onClick={() => setAngle((a) => Math.round(a / 180) * 180 + 180)} className="pressable shrink-0 rounded-full bg-ink px-3.5 py-2 text-[13px] font-semibold text-cream">
          {t("Turn around")}
        </button>
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-muted" aria-label={t("Colour key: hard sets a week")}>
        {(["low", "some", "good", "high"] as const).map((b) => (
          <li key={b} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: BAND_FILL[b] }} aria-hidden />{t(BAND_LABEL[b])} <span className="opacity-70">{b === "low" ? "1–3" : b === "some" ? "4–9" : b === "good" ? "10–20" : "20+"}</span></li>
        ))}
      </ul>
      {footer}
    </div>
  );
}
