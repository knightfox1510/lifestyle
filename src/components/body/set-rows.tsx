"use client";

import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export type SetRow = { weight: string; reps: string };

export const toRows = (sets: { weight: number | null; reps: number }[]): SetRow[] => sets.map((s) => ({ weight: s.weight === null ? "" : String(s.weight), reps: String(s.reps) }));
export const fromRows = (rows: SetRow[]) => rows.map((r) => ({ weight: r.weight === "" ? null : Number(r.weight), reps: Number(r.reps) }));

/** One line per set, each with its own weight and reps. A new line copies the one above. Sent as the "rows" field. */
export function SetRows({ rows, onChange, weightLabel, note }: { rows: SetRow[]; onChange: (rows: SetRow[]) => void; weightLabel: string; note?: string | null }) {
  const t = useT();
  const edit = (i: number, patch: Partial<SetRow>) => {
    // A weight typed on one set carries to the sets after it that still had the old one.
    const old = rows[i].weight;
    onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : patch.weight !== undefined && k > i && r.weight === old ? { ...r, weight: patch.weight } : r)));
  };
  const cols = "grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2";
  return (
    <div className="space-y-1.5">
      <input type="hidden" name="rows" value={JSON.stringify(fromRows(rows))} />
      <div className={`${cols} text-[12px] text-fg-muted`} aria-hidden><span className="text-center">{t("Set")}</span><span className="text-center">{weightLabel}</span><span className="text-center">{t("Reps")}</span><span /></div>
      {note ? <p className="text-[12px] text-fg-muted">{note}</p> : null}
      {rows.map((r, i) => (
        <div key={i} className={cols}>
          <b className="text-center text-[13px]">{i + 1}</b>
          <Input aria-label={t("Weight, set {n}", { n: i + 1 })} type="number" inputMode="decimal" step="0.25" min={0} max={500} placeholder="0" value={r.weight} onChange={(e) => edit(i, { weight: e.target.value })} className="text-center text-[17px] font-semibold" />
          <Input aria-label={t("Reps, set {n}", { n: i + 1 })} type="number" inputMode="numeric" min={1} max={100} required value={r.reps} onChange={(e) => edit(i, { reps: e.target.value })} className="text-center text-[17px] font-semibold" />
          {rows.length > 1 ? <button type="button" aria-label={t("Remove set {n}", { n: i + 1 })} onClick={() => onChange(rows.filter((_, k) => k !== i))} className="grid size-8 place-items-center text-fg-muted"><X className="size-4" aria-hidden /></button> : <span />}
        </div>
      ))}
      {rows.length < 10 ? <button type="button" onClick={() => onChange([...rows, { ...rows[rows.length - 1] }])} className="flex w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-border py-2 text-[13.5px] font-semibold text-accent"><Plus className="size-4" aria-hidden />{t("Add set")}</button> : null}
    </div>
  );
}
