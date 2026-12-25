"use client";

import { Button, Input, Select, cx } from "@/components/ui";
import { shortDate } from "@/lib/dates";
import { amountOn, describeCycle, stepOn, validSteps, type DoseStep } from "@/modules/medicines/cycle";

const PRESETS: { label: string; steps: DoseStep[]; repeat: boolean }[] = [
  { label: "2 → 1, every 14 days", steps: [{ amount: 2, days: 14 }, { amount: 1, days: 14 }], repeat: true },
  { label: "21 days on, 7 off", steps: [{ amount: 1, days: 21 }, { amount: 0, days: 7 }], repeat: true },
  { label: "Taper down", steps: [{ amount: 3, days: 5 }, { amount: 2, days: 5 }, { amount: 1, days: 5 }], repeat: false },
];

/**
 * A dose that changes over time: steps of "amount for N days", repeating (2 → 1 every 14 days, or 21 on / 7 off)
 * or staying on the last step (a taper). Shows the next few changes from the start date so it's easy to check.
 */
export function DoseSteps({ steps, repeat, unit, start, onChange }: { steps: DoseStep[]; repeat: boolean; unit: string; start: string; onChange: (steps: DoseStep[], repeat: boolean) => void }) {
  const set = (i: number, patch: Partial<DoseStep>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)), repeat);
  const error = validSteps(steps);
  const med = { dose_amount: 1, start_date: start, dose_steps: steps, dose_steps_repeat: repeat };
  // The next few changes from the start, to check against the prescription.
  const changes: { date: string; amount: number }[] = [];
  if (!error) {
    let d = start;
    for (let i = 0; i < 5; i++) {
      changes.push({ date: d, amount: amountOn(med, d) });
      const next = stepOn(med, d)?.next;
      if (!next) break;
      d = next.date;
    }
  }
  const label = (n: number) => (n === 0 ? "break" : `${n} ${unit}${n === 1 || unit.endsWith("s") ? "" : "s"}`);
  return (
    <div className="space-y-2.5 rounded-2xl bg-surface-2/50 p-3">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => onChange(p.steps, p.repeat)} className={cx("rounded-full px-3 py-1 text-xs", JSON.stringify(p.steps) === JSON.stringify(steps) && p.repeat === repeat ? "bg-accent-soft font-medium text-accent" : "bg-surface text-fg-muted")}>{p.label}</button>
        ))}
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-1.5 text-sm">
            <span className="w-4 shrink-0 text-xs text-fg-muted">{i + 1}.</span>
            <Input type="number" min={0} max={1000} step={0.25} value={s.amount} onChange={(e) => set(i, { amount: Number(e.target.value) })} className="w-16 shrink-0" aria-label={`Step ${i + 1} dose`} />
            <span className="truncate text-fg-muted">{unit}{unit.endsWith("s") ? "" : "s"} for</span>
            <Input type="number" min={1} max={365} value={s.days} onChange={(e) => set(i, { days: Math.round(Number(e.target.value)) })} className="w-16 shrink-0" aria-label={`Step ${i + 1} days`} />
            <span className="shrink-0 text-fg-muted">days</span>
            {steps.length > 2 ? <button type="button" aria-label={`Remove step ${i + 1}`} className="px-1 text-fg-muted hover:text-danger" onClick={() => onChange(steps.filter((_, j) => j !== i), repeat)}>×</button> : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        {steps.length < 12 ? <Button type="button" size="sm" variant="ghost" onClick={() => onChange([...steps, { amount: 1, days: steps[steps.length - 1]?.days ?? 14 }], repeat)}>+ step</Button> : null}
        <Select value={repeat ? "repeat" : "stay"} onChange={(e) => onChange(steps, e.target.value === "repeat")} aria-label="After the last step" className="!h-9 w-auto">
          <option value="repeat">Then start again (cycle)</option>
          <option value="stay">Then stay on the last step (taper)</option>
        </Select>
      </div>
      <p className="text-xs text-fg-muted">Dose 0 is a break (nothing to take). Counted from the start date. Use 0.5 for half a tablet.</p>
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : (
        <div className="text-xs">
          <p className="font-medium">{describeCycle(steps, unit, repeat)}</p>
          <p className="text-fg-muted">
            {changes.map((c) => `${shortDate(c.date)}: ${label(c.amount)}`).join(" → ")}
            {repeat ? " → …" : ", then stays"}
          </p>
        </div>
      )}
    </div>
  );
}
