"use client";

import { useEffect, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { EXERCISES, MUSCLES, MUSCLE_LABEL, exerciseInfo } from "@/modules/body/muscles";
import { addSets } from "@/app/(app)/body/strength-actions";
import { SetRows, type SetRow } from "@/components/body/set-rows";
import { findExercise } from "@/modules/fitness/library";
import { weightNote } from "@/modules/fitness/workout";
import { useT } from "@/lib/i18n/client";
import { celebrateRecord } from "@/components/body/record-moment";
import { useSafeActionState } from "@/lib/use-safe";

/** Log sets: pick or type the exercise (known lifts fill in the muscle), then each set's weight and reps. */
export function SetForm({ ownerId, today, recent }: { ownerId: string; today: string; /** Exercises you logged lately, first in the list. */ recent: string[] }) {
  const t = useT();
  const [state, action] = useSafeActionState(addSets, null);
  // A new personal best gets its own moment (the page's RecordMomentHost shows it).
  useEffect(() => celebrateRecord(state?.record), [state]);
  const [exercise, setExercise] = useState(recent[0] ?? "");
  const known = exerciseInfo(exercise);
  const note = weightNote(findExercise(exercise)?.equipment);
  const [rows, setRows] = useState<SetRow[]>(() => Array.from({ length: 3 }, () => ({ weight: "", reps: "8" })));
  const names = [...new Set([...recent, ...EXERCISES.map((e) => e.name)])];
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ownerId" value={ownerId} />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Field label={t("Exercise")} className="col-span-2 sm:col-span-2">
          <Input name="exercise" list="hearth-exercises" required maxLength={60} value={exercise} onChange={(e) => setExercise(e.target.value)} placeholder={t("e.g. Deadlift")} />
          <datalist id="hearth-exercises">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label={t("Date")}>
          <Input name="performed_on" type="date" max={today} defaultValue={today} />
        </Field>
      </div>
      <SetRows rows={rows} onChange={setRows} weightLabel={note ? t("Kg each") : t("Weight (kg)")} note={note ? t(note) : null} />
      <div className="flex flex-wrap items-end gap-2.5">
        <Field label={known ? t("Muscle (from the lift)") : t("Main muscle")} className="min-w-40 flex-1">
          <Select name="muscle" key={known?.muscle ?? "custom"} defaultValue={known?.muscle ?? ""} required={!known}>
            {!known ? <option value="">{t("Pick one")}</option> : null}
            {MUSCLES.map((m) => <option key={m} value={m}>{t(MUSCLE_LABEL[m])}</option>)}
          </Select>
        </Field>
        <SubmitButton>{t("Log {n} sets", { n: rows.length })}</SubmitButton>
      </div>
      {/* A record has its own moment; the usual "Set logged" toast would sit on top of it. */}
      <ActionMessage state={state} toast={!state?.record} />
    </form>
  );
}
