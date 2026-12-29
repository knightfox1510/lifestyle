"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import type { Nutrients } from "@/modules/nutrition/nutrients";
import { amountText, convert, isGramLike, oddAmount, stepFor, withKatori } from "@/modules/nutrition/amount";

// Your bowl, remembered on this device.
const KATORI_KEY = "hearth:katori";
const SIZES = [{ ml: 100, label: "Small", w: 26 }, { ml: 150, label: "Medium", w: 38 }, { ml: 250, label: "Big", w: 52 }];
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const savedKatori = () => {
  try {
    const n = Number(localStorage.getItem(KATORI_KEY));
    return SIZES.some((s) => s.ml === n) ? n : 150;
  } catch {
    return 150;
  }
};
const chooseKatori = (ml: number) => {
  try {
    localStorage.setItem(KATORI_KEY, String(ml));
  } catch {}
  listeners.forEach((f) => f());
};
export const useKatori = () => useSyncExternalStore(subscribe, savedKatori, () => 150);

/** Calories eaten so far on the day being viewed, and the day's target. */
const DayKcal = createContext<{ eaten: number; target: number | null } | null>(null);
export const DayKcalProvider = ({ value, children }: { value: { eaten: number; target: number | null }; children: ReactNode }) => <DayKcal.Provider value={value}>{children}</DayKcal.Provider>;

export type PickerUnit = { key: string; label: string; grams: number; note?: string };

/**
 * How much: − / +, the measures that suit the food, and (with `nutrients`) the
 * numbers for that amount. `units` are for a standard katori; `onChange` gets
 * the unit already sized to yours.
 */
export function AmountPicker({ units: standard, unit: key, amount, onChange, nutrients, replaces = 0, label, compact }: {
  units: PickerUnit[];
  unit: string;
  amount: number;
  onChange: (unit: string, amount: number) => void;
  nutrients?: Nutrients | null;
  /** Calories already counted in the day for this entry. */
  replaces?: number;
  label?: string;
  compact?: boolean;
}) {
  const t = useT();
  const day = useContext(DayKcal);
  const ml = useKatori();
  const units = withKatori(standard, ml);
  const unit = units.find((u) => u.key === key) ?? units[0];
  const grams = amount * unit.grams;
  const step = stepFor(unit.key);
  const set = (n: number) => onChange(unit.key, Math.max(0, Math.round(n * 100) / 100));
  const name = (u: PickerUnit) => {
    const word = t(u.label);
    if (isGramLike(u.key) || u.key === "portion") return word;
    return `${word} · ${Math.round(u.grams)} g`;
  };
  const kcal = nutrients?.calories === undefined ? null : Math.round(nutrients.calories);
  const after = day && kcal !== null ? Math.round(day.eaten - replaces + kcal) : null;
  const button = cx("pressable grid shrink-0 place-items-center rounded-full bg-surface-2", compact ? "size-8" : "size-11");

  return (
    <div className="space-y-2.5" role="group" aria-label={label ?? t("How much")}>
      <div className={cx("flex items-center gap-4", compact ? "justify-start" : "justify-center")}>
        <button type="button" className={button} onClick={() => set(amount - step)} disabled={amount - step <= 0} aria-label={t("Less")}><Minus className="size-5" aria-hidden /></button>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={amount || ""}
          onChange={(e) => set(Number(e.target.value) || 0)}
          aria-label={t("Amount")}
          title={amountText(amount)}
          className={cx("w-24 rounded-xl bg-transparent text-center font-semibold tabular-nums [appearance:textfield] focus:bg-surface-2 [&::-webkit-inner-spin-button]:appearance-none", compact ? "h-8 text-[18px]" : "h-12 text-[32px]")}
        />
        <button type="button" className={button} onClick={() => set(amount + step)} aria-label={t("More")}><Plus className="size-5" aria-hidden /></button>
      </div>
      <div className={cx("flex flex-wrap gap-1.5", compact ? "" : "justify-center")}>
        {units.map((u) => (
          <button
            key={u.key}
            type="button"
            aria-pressed={u.key === unit.key}
            // Keep the same amount of food when switching measures.
            onClick={() => u.key !== unit.key && onChange(u.key, convert(grams, u))}
            className={cx("rounded-full border px-3 py-1 text-xs", u.key === unit.key ? "border-accent bg-accent-soft font-medium text-accent" : "border-border text-fg-muted")}
          >
            {name(u)}
          </button>
        ))}
      </div>
      {unit.key === "katori" && !compact ? (
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t("Which katori?")}>
          {SIZES.map((s) => (
            <button key={s.ml} type="button" aria-pressed={ml === s.ml} onClick={() => chooseKatori(s.ml)} className={cx("flex flex-col items-center gap-1 rounded-xl border py-2 text-xs", ml === s.ml ? "border-accent bg-accent-soft text-accent" : "border-border text-fg-muted")}>
              <span aria-hidden className="border-2 border-t border-current" style={{ width: s.w, height: s.w / 2, borderRadius: "0 0 99px 99px" }} />
              {t(s.label)} · {s.ml} ml
            </button>
          ))}
        </div>
      ) : null}
      {unit.note ? <p className="text-xs text-fg-muted">{t(unit.note)}</p> : null}
      {oddAmount(amount, unit) ? <p role="alert" className="text-xs font-medium text-danger">{t("That's a lot: {grams} g. Check the amount and the measure.", { grams: Math.round(grams) })}</p> : null}
      {nutrients && !compact ? (
        <div className="space-y-2 rounded-xl bg-surface-2 p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p><span className="font-display text-[30px] leading-none tabular-nums">{kcal ?? "–"}</span> <span className="text-xs text-fg-muted">kcal</span></p>
            {unit.key === "portion" ? null : <p className="text-xs text-fg-muted tabular-nums">{Math.round(grams)} g</p>}
          </div>
          <dl className="grid grid-cols-4 gap-1.5 text-center">
            {([["Protein", nutrients.protein_g], ["Carbs", nutrients.carbs_g], ["Fat", nutrients.fat_g], ["Fibre", nutrients.fiber_g]] as const).map(([what, v]) => (
              <div key={what} className="rounded-lg bg-surface py-1.5">
                <dd className="text-sm font-semibold tabular-nums">{v === undefined ? "–" : Math.round(v * 10) / 10} g</dd>
                <dt className="text-[11px] text-fg-muted">{t(what)}</dt>
              </div>
            ))}
          </dl>
          {after !== null && day?.target ? (
            <div>
              <p className="text-xs text-fg-muted">{t("Your day after this: {kcal} of {target} kcal", { kcal: after, target: day.target })}</p>
              <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface"><div className={cx("h-full rounded-full", after > day.target ? "bg-danger" : "bg-green")} style={{ width: `${Math.min(100, (after / day.target) * 100)}%` }} /></div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
