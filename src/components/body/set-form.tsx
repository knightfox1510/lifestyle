"use client";

import { useActionState, useEffect, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { EXERCISES, MUSCLES, MUSCLE_LABEL, exerciseInfo } from "@/modules/body/muscles";
import { addSets } from "@/app/(app)/body/strength-actions";
import { useT } from "@/lib/i18n/client";
import { celebrateRecord } from "@/components/body/record-moment";

/** Log sets: pick or type the exercise (known lifts fill in the muscle), weight, reps and how many sets. */
export function SetForm({ ownerId, today, recent }: { ownerId: string; today: string; /** Exercises you logged lately, first in the list. */ recent: string[] }) {
  const t = useT();
  const [state, action] = useActionState(addSets, null);
  // A new personal best gets its own moment (the page's RecordMomentHost shows it).
  useEffect(() => celebrateRecord(state?.record), [state]);
  const [exercise, setExercise] = useState(recent[0] ?? "");
  const known = exerciseInfo(exercise);
  const names = [...new Set([...recent, ...EXERCISES.map((e) => e.name)])];
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ownerId" value={ownerId} />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
        <Field label={t("Exercise")} className="col-span-2 sm:col-span-2">
          <Input name="exercise" list="hearth-exercises" required maxLength={60} value={exercise} onChange={(e) => setExercise(e.target.value)} placeholder={t("e.g. Deadlift")} />
          <datalist id="hearth-exercises">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label={t("Weight (kg)")}>
          <Input name="weight_kg" type="number" step="0.5" min={0} max={500} placeholder={t("0 = body weight")} />
        </Field>
        <Field label={t("Reps")}>
          <Input name="reps" type="number" min={1} max={100} required defaultValue={8} />
        </Field>
        <Field label={t("Sets")}>
          <Input name="sets" type="number" min={1} max={10} defaultValue={3} />
        </Field>
        <Field label={t("Date")}>
          <Input name="performed_on" type="date" max={today} defaultValue={today} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label={known ? t("Muscle (from the lift)") : t("Main muscle")} className="min-w-40 flex-1">
          <Select name="muscle" key={known?.muscle ?? "custom"} defaultValue={known?.muscle ?? ""} required={!known}>
            {!known ? <option value="">{t("Pick one")}</option> : null}
            {MUSCLES.map((m) => <option key={m} value={m}>{t(MUSCLE_LABEL[m])}</option>)}
          </Select>
        </Field>
        <SubmitButton>{t("Log sets")}</SubmitButton>
      </div>
      {/* A record has its own moment; the usual "Set logged" toast would sit on top of it. */}
      <ActionMessage state={state} toast={!state?.record} />
    </form>
  );
}
