"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Before and after, one on top of the other, with a handle you drag to reveal the change. */
export function PhotoCompare({ before, after }: { before: { url: string; label: string }; after: { url: string; label: string } }) {
  const t = useT();
  const [pos, setPos] = useState(50);
  return (
    <div className="space-y-2">
      <div className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-[18px] bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after.url} alt={after.label} className="absolute inset-0 size-full object-cover" draggable={false} />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={before.url} alt={before.label} className="absolute inset-0 size-full object-cover" draggable={false} />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0/.25)]" style={{ left: `${pos}%` }}>
          <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[13px] font-bold text-ink shadow">⇆</span>
        </div>
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{before.label}</span>
        <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{after.label}</span>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label={t("Slide between before and after")} className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
      </div>
    </div>
  );
}

type Shot = { id: string; url: string; label: string; date: string; weight: number | null };

/** Pick any two photos of one pose and compare them: a slider over each other, or side by side. */
export function PhotoComparer({ shots }: { shots: Shot[] }) {
  const t = useT();
  // shots: newest first. Default: the first photo against the latest.
  const [a, setA] = useState(shots.at(-1)!.id);
  const [b, setB] = useState(shots[0].id);
  const [mode, setMode] = useState<"slider" | "side">("slider");
  const before = shots.find((s) => s.id === a) ?? shots.at(-1)!;
  const after = shots.find((s) => s.id === b) ?? shots[0];
  const days = Math.round((Date.parse(after.date) - Date.parse(before.date)) / 86_400_000);
  const dw = before.weight != null && after.weight != null ? Math.round((after.weight - before.weight) * 10) / 10 : null;
  const pick = (value: string, set: (v: string) => void, label: string) => (
    <select value={value} onChange={(e) => set(e.target.value)} aria-label={label} className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-surface px-2 text-[13px]">
      {shots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select>
  );
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {pick(a, setA, t("Before"))}
        <span className="text-fg-muted" aria-hidden>→</span>
        {pick(b, setB, t("After"))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-fg-muted">
          {days ? t("{n} days apart", { n: Math.abs(days) }) : t("Same day")}{dw != null ? ` · ${dw > 0 ? "+" : ""}${dw} kg` : ""}
        </p>
        <div role="radiogroup" aria-label={t("How to compare")} className="flex rounded-full bg-surface-2 p-0.5 text-[12px] font-medium">
          {(["slider", "side"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`rounded-full px-3 py-1 ${mode === m ? "bg-ink text-cream" : ""}`}>{m === "slider" ? t("Slider") : t("Side by side")}</button>
          ))}
        </div>
      </div>
      {mode === "slider" ? (
        <PhotoCompare key={`${before.id}-${after.id}`} before={before} after={after} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {[before, after].map((s, i) => (
            <figure key={`${s.id}-${i}`} className="relative overflow-hidden rounded-[18px] bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.url} alt={s.label} className="aspect-[3/4] w-full object-cover" />
              <figcaption className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{s.label}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
