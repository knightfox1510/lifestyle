"use client";

import { useToast } from "@/components/toaster";

import { useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { PeoplePortions, type PersonPortion } from "@/components/nutrition-ui";
import type { Meal } from "@/lib/types";
import { MEAL_META, MEAL_ORDER, eatenAtFor, mealForHour, type LogDay } from "@/modules/food/meta";
import { forGrams, type Nutrients } from "@/modules/nutrition/nutrients";
import { toGrams, unitsFor } from "@/modules/nutrition/measures";
import { quantityText, toMeasure, withKatori } from "@/modules/nutrition/amount";
import { AmountPicker, useKatori } from "@/components/food/amount-picker";

import { logFoodForPeople } from "./actions";
import type { PlateItem } from "./plate";
import { useT } from "@/lib/i18n/client";
import { safely } from "@/lib/offline-safe";
import { useSafeTransition } from "@/lib/use-safe";

/** Log an amount of a food with per-100 g data (packaged product, own food). */
export function FoodAmountLogger({
  name,
  per100,
  servingG,
  servingLabel,
  irritants,
  accuracy,
  me,
  people,
  meal: presetMeal,
  day,
  onLogged,
  onPlate,
  plating,
  stapleKey,
  liquid,
}: {
  name: string;
  per100: Nutrients;
  servingG: number | null;
  servingLabel?: string | null;
  irritants: string[];
  accuracy: "label" | "calculated";
  me: string;
  people: PersonPortion[];
  /** Preset meal (from a meal card's Add) and the diary day being filled in. */
  meal?: Meal;
  day?: LogDay;
  onLogged?: () => void;
  /** In the add sheet: put it on the plate instead of logging it now. */
  onPlate?: (item: Omit<PlateItem, "id">) => void;
  plating?: boolean;
  /** Built-in food key, for its piece weight, peel/seed share and density. */
  stapleKey?: string | null;
  /** Poured by ml (drinks); assumed 1 g/ml unless the food's density is known. */
  liquid?: boolean;
}) {
  const [label, setLabel] = useState(name);
  const standard = unitsFor({ stapleKey, servingG, servingLabel, liquid });
  const units = withKatori(standard, useKatori());
  const [picked, setPicked] = useState(() => ({ unit: standard[0].key, amount: standard[0].key === "g" ? 100 : 1 }));
  const unit = units.find((u) => u.key === picked.unit) ?? units[0];
  const amount = picked.amount;
  const [meal, setMeal] = useState<Meal>(() => presetMeal ?? mealForHour(new Date().getHours()));
  const [who, setWho] = useState<Record<string, number>>({ [me]: 1 });
  const [msg, setMsg] = useState<{ tone: "accent" | "danger"; text: string } | null>(null);
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const t = useT();
  const grams = toGrams(amount, unit);
  const n = forGrams(per100, grams);

  return (
    <div className="space-y-2">
      <Field label={t("Name in your diary")}>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} />
      </Field>
      <AmountPicker units={standard} unit={unit.key} amount={amount} onChange={(u, a) => setPicked({ unit: u, amount: a })} nutrients={n} />
      {onPlate ? null : (
        <Field label={t("Meal")} className="w-40">
          <Select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEAL_ORDER.map((m) => (
              <option key={m} value={m}>{t(MEAL_META[m].label)}</option>
            ))}
          </Select>
        </Field>
      )}
      {plating ? null : <PeoplePortions people={people} value={who} onChange={setWho} />}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <div className="flex flex-wrap gap-2">
      {onPlate ? (
        <Button size="sm" variant={plating ? "primary" : "secondary"} disabled={grams <= 0 || !label.trim()} onClick={() => onPlate({ name: label.trim(), units: standard, unit: unit.key, amount, nutrients: per100, base: 100, weighed: true, accuracy, irritants })}>
          {t("Add to plate")}
        </Button>
      ) : null}
      {plating ? null : <Button
        size="sm"
        disabled={pending || grams <= 0 || !label.trim() || !Object.values(who).some((v) => v > 0)}
        onClick={() =>
          start(async () => {
            const r = await safely(() => logFoodForPeople(
              Object.entries(who).filter(([, f]) => f > 0).map(([ownerId, factor]) => ({ ownerId, factor })),
              meal,
              [{ description: label.trim(), quantity: quantityText(amount, unit), grams, measure: toMeasure(units, unit.key, amount), nutrients: n as Record<string, number>, accuracy, irritants, source: "manual" }],
              eatenAtFor(day, meal),
            ));
            setMsg(r.error ? { tone: "danger", text: t(r.error) } : { tone: "accent", text: r.message ?? "Logged." });
            if (!r.error) {
              toast(r.message ?? "Logged.", { kind: "food" });
              onLogged?.();
            }
          })
        }
      >
        {t("Log it")}
      </Button>}
      </div>
    </div>
  );
}
