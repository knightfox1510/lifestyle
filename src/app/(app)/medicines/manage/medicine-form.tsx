"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button, Card, Checkbox, Field, Input, Select, Textarea, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { MEDICINE_FORMS, type Medicine } from "@/lib/types";
import { FrequencyPicker, repeatColumns, type FrequencyValue } from "@/components/frequency-picker";
import { frequencyOf } from "@/modules/schedule";
import { saveMedicine } from "../actions";
import { MedicineLookupButtons, MedicineNutrientFields } from "./medicine-lookup";
import { DoseSteps } from "./dose-steps";
import type { DoseStep } from "@/modules/medicines/cycle";
import { useSafeActionState } from "@/lib/use-safe";

const PRESETS: Record<string, string[]> = {
  "Once a day": ["08:00"],
  "Twice a day": ["08:00", "20:00"],
  "Three times": ["08:00", "14:00", "20:00"],
  "At bedtime": ["22:00"],
  "As needed": [],
};

export function MedicineForm({
  ownerId,
  medicine,
  today,
  timelineAvailable,
}: {
  ownerId: string;
  medicine?: Medicine;
  today: string;
  timelineAvailable: boolean;
}) {
  const [open, setOpen] = useState(Boolean(medicine));
  const [times, setTimes] = useState<string[]>(medicine?.times ?? ["08:00"]);
  const [weekendOn, setWeekendOn] = useState(Boolean(medicine?.weekend_times?.length));
  const [weekendTimes, setWeekendTimes] = useState<string[]>(medicine?.weekend_times?.length ? medicine.weekend_times : ["09:30"]);
  const [freq, setFreq] = useState<FrequencyValue>(() => {
    const r = { days_of_week: medicine?.days_of_week ?? null, repeat_every_days: medicine?.repeat_every_days ?? null };
    return { frequency: frequencyOf(r), days: r.days_of_week ?? [0, 1, 2, 3, 4, 5, 6], every: r.repeat_every_days ?? 14 };
  });
  const cols = repeatColumns(freq);
  const days = cols.days_of_week ?? [];
  const [name, setName] = useState(medicine?.name ?? "");
  const [strength, setStrength] = useState(medicine?.strength ?? "");
  const [form, setForm] = useState<string>(medicine?.form ?? "tablet");
  const [unit, setUnit] = useState(medicine?.dose_unit ?? "tablet");
  const [cycled, setCycled] = useState(Boolean(medicine?.dose_steps && medicine.dose_steps.length >= 2));
  const [steps, setSteps] = useState<DoseStep[]>(medicine?.dose_steps?.length ? medicine.dose_steps : [{ amount: 2, days: 14 }, { amount: 1, days: 14 }]);
  const [stepsRepeat, setStepsRepeat] = useState(medicine?.dose_steps_repeat !== false);
  const [start, setStart] = useState(medicine?.start_date ?? today);
  const [ingredients, setIngredients] = useState(medicine?.ingredients ?? "");
  const [nutrients, setNutrients] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(medicine?.nutrients ?? {}).map(([k, v]) => [k, String(v)])));
  const nutrientJson = JSON.stringify(Object.fromEntries(Object.entries(nutrients).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number.isFinite(v as number) && (v as number) > 0)));
  const formRef = useRef<HTMLFormElement>(null);
  const [formKey, setFormKey] = useState(0);
  // An old error ("Add the medicine name") shouldn't linger after Clear or Close.
  const [showMsg, setShowMsg] = useState(true);
  /** Back to an empty form: every field, typed or picked (fields with a default reset by remounting). */
  const clear = (keepMessage = false) => {
    if (!keepMessage) setShowMsg(false);
    setTimes(["08:00"]);
    setWeekendOn(false);
    setWeekendTimes(["09:30"]);
    setFreq({ frequency: "daily", days: [0, 1, 2, 3, 4, 5, 6], every: 14 });
    setName("");
    setStrength("");
    setForm("tablet");
    setUnit("tablet");
    setIngredients("");
    setNutrients({});
    setCycled(false);
    setSteps([{ amount: 2, days: 14 }, { amount: 1, days: 14 }]);
    setStepsRepeat(true);
    setStart(today);
    formRef.current?.reset();
    setFormKey((k) => k + 1);
  };
  const [state, action] = useSafeActionState(async (prev: Awaited<ReturnType<typeof saveMedicine>> | null, form: FormData) => {
    const res = await saveMedicine(prev, form);
    if (res.ok && !medicine) clear(true);
    return res;
  }, null);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full rounded-2xl border border-dashed border-border px-4 py-3 text-left text-sm text-fg-muted hover:bg-surface">
        + Add a medicine or course
      </button>
    );
  }

  return (
    <Card>
      <form key={formKey} ref={formRef} action={action} onSubmit={() => setShowMsg(true)} className="space-y-3">
        <input type="hidden" name="ownerId" value={ownerId} />
        <input type="hidden" name="id" value={medicine?.id ?? ""} />
        {times.map((t, i) => (
          <input key={i} type="hidden" name="times" value={t} />
        ))}
        {weekendOn ? <input type="hidden" name="weekend_on" value="on" /> : null}
        {weekendTimes.map((t, i) => (
          <input key={`w${i}`} type="hidden" name="weekend_times" value={t} />
        ))}
        <input type="hidden" name="repeat_every_days" value={cols.repeat_every_days ?? ""} />
        {days.map((d) => (
          <input key={d} type="hidden" name="days_of_week" value={d} />
        ))}
        <input type="hidden" name="nutrients" value={nutrientJson} />
        <input type="hidden" name="dose_steps" value={cycled ? JSON.stringify(steps) : ""} />
        <input type="hidden" name="dose_steps_repeat" value={stepsRepeat ? "repeat" : "stay"} />
        <h2 className="font-semibold">{medicine ? `Edit ${medicine.name}` : "New medicine"}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name" className="sm:col-span-2">
            <Input name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Solifenacin" />
          </Field>
          <Field label="Strength">
            <Input name="strength" maxLength={60} value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="5 mg" />
          </Field>
          <MedicineLookupButtons
            name={name}
            strength={strength}
            onResult={(info) => {
              if (info.name && !name.trim()) setName(info.name);
              if (info.strength && !strength.trim()) setStrength(info.strength);
              if (info.form) setForm(info.form);
              if (info.unit) setUnit(info.unit);
              if (info.ingredients) setIngredients(info.ingredients);
              setNutrients(Object.fromEntries(Object.entries(info.per_unit).filter(([, v]) => v != null && v > 0).map(([k, v]) => [k, String(v)])));
            }}
          />
          <Field label="Contains (composition)" className="sm:col-span-3">
            <Input name="ingredients" maxLength={400} value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder="e.g. Calcium carbonate 1250 mg + Vitamin D3 250 IU" />
          </Field>
          <Field label="Form">
            <Select name="form" value={form} onChange={(e) => setForm(e.target.value)}>
              {MEDICINE_FORMS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </Select>
          </Field>
          <Field label={cycled ? "Dose (see steps)" : "Dose"}>
            {cycled ? (
              <>
                <input type="hidden" name="dose_amount" value={steps.find((x) => x.amount > 0)?.amount ?? 1} />
                <Input disabled value="Changes" aria-label="Dose changes over time" />
              </>
            ) : (
              <Input name="dose_amount" type="number" min={0.25} step={0.25} required defaultValue={medicine?.dose_amount ?? 1} />
            )}
          </Field>
          <Field label="Unit">
            <Input name="dose_unit" required maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="tablet / ml / puff" />
          </Field>
        </div>

        <div className="space-y-2">
          <Checkbox checked={cycled} onChange={(e) => setCycled(e.target.checked)} label="The dose changes over time (cycle or taper)" />
          {cycled ? <DoseSteps steps={steps} repeat={stepsRepeat} unit={unit || "tablet"} start={start} onChange={(s, r) => { setSteps(s); setStepsRepeat(r); }} /> : null}
        </div>

        <MedicineNutrientFields values={nutrients} unit={unit} onChange={setNutrients} />

        <div className="space-y-2">
          <span className="text-sm font-medium">When</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(PRESETS).map(([label, preset]) => (
              <button
                key={label}
                type="button"
                onClick={() => setTimes(preset)}
                className={cx(
                  "rounded-full px-3 py-1 text-xs",
                  JSON.stringify(preset) === JSON.stringify(times) ? "bg-accent-soft font-medium text-accent" : "bg-surface-2 text-fg-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {times.map((t, i) => (
              <span key={i} className="flex items-center gap-1">
                <Input
                  type="time"
                  value={t}
                  aria-label={`Dose time ${i + 1}`}
                  className="w-32"
                  onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
                />
                <button type="button" aria-label="Remove time" className="px-1 text-fg-muted hover:text-danger" onClick={() => setTimes(times.filter((_, j) => j !== i))}>
                  ×
                </button>
              </span>
            ))}
            {times.length < 8 ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setTimes([...times, "12:00"])}>
                + time
              </Button>
            ) : null}
            {times.length === 0 ? <span className="text-xs text-fg-muted">Taken as needed (no schedule)</span> : null}
          </div>
          {times.length ? <FrequencyPicker value={freq} onChange={setFreq} startLabel="the start date below" /> : null}
          {times.length ? (
            <div className="space-y-2">
              <Checkbox checked={weekendOn} onChange={(e) => setWeekendOn(e.target.checked)} label="Different times at weekends" hint="Saturday and Sunday, e.g. a later morning dose" />
              {weekendOn ? (
                <div className="flex flex-wrap items-center gap-2 pl-7">
                  {weekendTimes.map((t, i) => (
                    <span key={i} className="flex items-center gap-1">
                      <Input type="time" value={t} aria-label={`Weekend time ${i + 1}`} className="w-32" onChange={(e) => setWeekendTimes(weekendTimes.map((x, j) => (j === i ? e.target.value : x)))} />
                      {weekendTimes.length > 1 ? <button type="button" aria-label="Remove weekend time" className="px-1 text-fg-muted hover:text-danger" onClick={() => setWeekendTimes(weekendTimes.filter((_, j) => j !== i))}>×</button> : null}
                    </span>
                  ))}
                  {weekendTimes.length < 8 ? <Button type="button" size="sm" variant="ghost" onClick={() => setWeekendTimes([...weekendTimes, "21:00"])}>+ time</Button> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start">
            <Input type="date" name="start_date" required value={start} onChange={(e) => setStart(e.target.value || today)} />
          </Field>
          <Field label="End (leave empty if ongoing)">
            <Input type="date" name="end_date" defaultValue={medicine?.end_date ?? ""} />
          </Field>
          <Field label="Pills / units in stock" hint="Goes down automatically when you mark a dose taken.">
            <Input type="number" name="stock_count" min={0} step="any" defaultValue={medicine?.stock_count ?? ""} />
          </Field>
          <Field label="Warn me at">
            <Input type="number" name="refill_threshold" min={0} step="any" defaultValue={medicine?.refill_threshold ?? ""} placeholder="e.g. 7" />
          </Field>
          <Field label="Taken for">
            <Input name="reason" maxLength={200} defaultValue={medicine?.reason ?? ""} placeholder="e.g. overactive bladder" />
          </Field>
          <Field label="Prescribed by">
            <Input name="prescribed_by" maxLength={120} defaultValue={medicine?.prescribed_by ?? ""} />
          </Field>
        </div>
        <Field label="Instructions">
          <Textarea name="instructions" maxLength={300} defaultValue={medicine?.instructions ?? ""} placeholder="After food, with water…" className="min-h-14" />
        </Field>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Checkbox name="include_in_ai" defaultChecked={medicine?.include_in_ai ?? true} label="Use in AI suggestions" />
          {!medicine && timelineAvailable ? <Checkbox name="add_to_timeline" defaultChecked label="Also add to medical timeline" /> : null}
        </div>
        {showMsg ? <ActionMessage state={state} /> : null}
        <div className="flex gap-2">
          <SubmitButton>{medicine ? "Save" : "Add medicine"}</SubmitButton>
          {medicine ? (
            <Link href="/medicines/manage" className="rounded-xl px-4 py-2 text-sm text-fg-muted hover:bg-surface-2">Cancel</Link>
          ) : (
            <>
              <Button type="button" variant="ghost" onClick={() => clear()}>Clear</Button>
              <Button type="button" variant="ghost" onClick={() => { clear(); setOpen(false); }}>Close</Button>
            </>
          )}
        </div>
      </form>
    </Card>
  );
}
