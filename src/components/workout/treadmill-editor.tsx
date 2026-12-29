"use client";

import { Minus, Plus, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { TREADMILL, treadmillKm, treadmillMinutes, type Segment } from "@/modules/fitness/treadmill";

const FIELDS = [
  { key: "minutes", label: "Minutes", step: 1, range: TREADMILL.minutes },
  { key: "speed", label: "Speed (km/h)", step: 0.5, range: TREADMILL.speed },
  { key: "incline", label: "Incline (%)", step: 1, range: TREADMILL.incline },
] as const;

const fit = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(v * 10) / 10));

/** Minutes, speed and incline for each part of a treadmill session. */
export function TreadmillEditor({ value, onChange }: { value: Segment[]; onChange: (next: Segment[]) => void }) {
  const t = useT();
  const set = (i: number, key: keyof Segment, v: number) => onChange(value.map((s, j) => (j === i ? { ...s, [key]: v } : s)));
  return (
    <div className="space-y-2">
      {value.map((s, i) => (
        <fieldset key={i} className="space-y-1.5 rounded-[18px] bg-surface-2 p-3">
          {value.length > 1 ? (
            <div className="flex items-center justify-between">
              <legend className="float-left text-[12px] font-semibold text-fg-muted">{t("Part {n}", { n: i + 1 })}</legend>
              <button type="button" aria-label={t("Remove {x}", { x: t("Part {n}", { n: i + 1 }) })} onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded-full"><X className="size-4" aria-hidden /></button>
            </div>
          ) : null}
          {FIELDS.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-2">
              <span className="text-[13px]">{t(f.label)}</span>
              <span className="flex items-center gap-1">
                <button type="button" aria-label={t("Less {x}", { x: t(f.label) })} onClick={() => set(i, f.key, fit(s[f.key] - f.step, f.range))} className="grid size-8 place-items-center rounded-full bg-surface"><Minus className="size-4" aria-hidden /></button>
                <input type="number" inputMode="decimal" step="any" aria-label={t(f.label)} value={Number.isNaN(s[f.key]) ? "" : s[f.key]} onChange={(e) => set(i, f.key, e.target.value === "" ? NaN : Number(e.target.value))} onBlur={() => set(i, f.key, fit(Number.isNaN(s[f.key]) ? f.range[0] : s[f.key], f.range))} className="w-16 rounded-xl border border-border bg-bg px-1 py-1.5 text-center text-[15px] font-semibold tabular-nums" />
                <button type="button" aria-label={t("More {x}", { x: t(f.label) })} onClick={() => set(i, f.key, fit(s[f.key] + f.step, f.range))} className="grid size-8 place-items-center rounded-full bg-surface"><Plus className="size-4" aria-hidden /></button>
              </span>
            </div>
          ))}
        </fieldset>
      ))}
      {value.length < TREADMILL.segments ? <button type="button" onClick={() => onChange([...value, { ...value[value.length - 1], minutes: 5 }])} className="text-[13px] underline">+ {t("Add a part")}</button> : null}
      <p className="text-[13px] font-semibold tabular-nums">{t("{n} min", { n: treadmillMinutes(value.map(ready)) })} · {t("{n} km", { n: treadmillKm(value.map(ready)) })}</p>
    </div>
  );
}

/** A segment as it will be saved: in range, even while a box is half typed. */
export const ready = (s: Segment): Segment => ({ minutes: Math.round(fit(s.minutes || 1, TREADMILL.minutes)), speed: fit(s.speed || 1, TREADMILL.speed), incline: fit(s.incline || 0, TREADMILL.incline) });
