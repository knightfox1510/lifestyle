"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Card, Field, Input, Select } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { MEAL_META, MEAL_ORDER, eatenAtFor, mealForHour, type LogDay } from "@/modules/food/meta";
import type { Meal } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import { addManualFood } from "./actions";
import { safeAction } from "@/lib/offline-safe";

export function ManualFoodForm({ ownerId, day, meal: preset }: { ownerId: string; day?: LogDay; meal?: Meal }) {
  const t = useT();
  const [meal, setMeal] = useState<Meal>(preset ?? mealForHour(new Date().getHours()));
  const [state, action] = useActionState(safeAction(addManualFood), null);
  const form = useRef<HTMLFormElement>(null);
  const [saving, start] = useTransition();
  // Cleared only once it saved: with no signal, what you typed stays.
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  return (
    <Card>
      <form ref={form} onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); start(() => action(data)); }} className="grid gap-3 sm:grid-cols-6">
        <input type="hidden" name="ownerId" value={ownerId} />
        <input type="hidden" name="eaten_at" value={eatenAtFor(day, meal) ?? ""} />
        <Field label="Food" className="sm:col-span-3">
          <Input name="description" required maxLength={200} />
        </Field>
        <Field label="Quantity">
          <Input name="quantity" maxLength={60} placeholder="1 bowl" />
        </Field>
        <Field label="Meal" className="sm:col-span-2">
          <Select name="meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEAL_ORDER.map((m) => (
              <option key={m} value={m}>{t(MEAL_META[m].label)}</option>
            ))}
          </Select>
        </Field>
        {[
          ["calories", "kcal"],
          ["protein_g", "Protein g"],
          ["carbs_g", "Carbs g"],
          ["fat_g", "Fat g"],
          ["fiber_g", "Fibre g"],
        ].map(([name, label]) => (
          <Field key={name} label={label}>
            <Input name={name} type="number" min={0} step="any" />
          </Field>
        ))}
        <div className="flex items-end gap-2 sm:col-span-6">
          <SubmitButton pending={saving}>Add</SubmitButton>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
