"use client";

import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { Button, Notice } from "@/components/ui";
import { PeoplePortions, type PersonPortion } from "@/components/nutrition-ui";
import { useKatori } from "@/components/food/amount-picker";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import type { Meal } from "@/lib/types";
import { MEAL_META, eatenAtFor, type LogDay } from "@/modules/food/meta";
import { amountText, quantityText, stepFor } from "@/modules/nutrition/amount";
import { logFoodForPeople } from "./actions";
import { plated, type PlateItem } from "./plate";
import { safely } from "@/lib/offline-safe";
import { useSafeTransition } from "@/lib/use-safe";

export function PlateView({ items, onChange, me, people, meal, day, onLogged }: { onLogged?: () => void; items: PlateItem[]; onChange: (items: PlateItem[]) => void; me: string; people: PersonPortion[]; meal: Meal; day: LogDay }) {
  const t = useT();
  const katori = useKatori();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [who, setWho] = useState<Record<string, number>>({ [me]: 1 });
  const [error, setError] = useState<string | null>(null);
  if (!items.length) return null;
  const rows = items.map((item) => ({ item, ...plated(item, katori) }));
  const total = (k: "calories" | "protein_g" | "carbs_g" | "fat_g") => Math.round(rows.reduce((a, r) => a + (r.nutrients[k] ?? 0), 0));
  const set = (id: number, amount: number) => onChange(items.map((x) => (x.id === id ? { ...x, amount: Math.round(amount * 100) / 100 } : x)));
  const round = "pressable grid size-8 shrink-0 place-items-center rounded-full bg-surface-2";

  const log = () =>
    start(async () => {
      const r = await safely(() => logFoodForPeople(
        Object.entries(who).filter(([, f]) => f > 0).map(([ownerId, factor]) => ({ ownerId, factor })),
        meal,
        rows.map(({ item, unit, grams, nutrients, measure }) => ({
          description: item.name,
          quantity: quantityText(item.amount, unit),
          grams: item.weighed ? Math.round(grams * 10) / 10 : null,
          measure: item.weighed ? measure : null,
          nutrients: nutrients as Record<string, number>,
          accuracy: item.accuracy,
          irritants: item.irritants,
          recipe_id: item.recipe_id ?? null,
          dish_id: item.dish_id ?? null,
          source: "manual" as const,
        })),
        eatenAtFor(day, meal),
      ));
      if (r.error) return setError(t(r.error));
      setError(null);
      toast(r.message ?? t("Logged."), { kind: "food" });
      onChange([]);
      onLogged?.();
    });

  return (
    <section aria-label={t("Your plate")} className="sticky bottom-0 -mx-4 space-y-2 border-t border-border bg-surface px-4 pb-2 pt-3 md:-mx-6 md:px-6">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{items.length === 1 ? t("{meal} plate · 1 item", { meal: t(MEAL_META[meal].label) }) : t("{meal} plate · {n} items", { meal: t(MEAL_META[meal].label), n: items.length })}</h3>
        <span className="font-semibold tabular-nums">{total("calories")} kcal</span>
      </div>
      <p className="text-xs tabular-nums text-fg-muted">{t("Protein")} {total("protein_g")} g · {t("Carbs")} {total("carbs_g")} g · {t("Fat")} {total("fat_g")} g</p>
      <ul className="max-h-[30dvh] space-y-1 overflow-y-auto">
        {rows.map(({ item, unit }) => (
          <li key={item.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{item.name}</span>
              <span className="block truncate text-xs text-fg-muted">{quantityText(item.amount, unit)}</span>
            </span>
            <button type="button" className={round} disabled={item.amount - stepFor(unit.key) <= 0} onClick={() => set(item.id, item.amount - stepFor(unit.key))} aria-label={t("Less {name}", { name: item.name })}><Minus className="size-4" aria-hidden /></button>
            <span className="w-9 text-center text-sm font-semibold tabular-nums">{amountText(item.amount)}</span>
            <button type="button" className={round} onClick={() => set(item.id, item.amount + stepFor(unit.key))} aria-label={t("More {name}", { name: item.name })}><Plus className="size-4" aria-hidden /></button>
            <button type="button" className="rounded p-1 text-fg-muted" onClick={() => onChange(items.filter((x) => x.id !== item.id))} aria-label={t("Remove {name}", { name: item.name })}><X className="size-4" aria-hidden /></button>
          </li>
        ))}
      </ul>
      <PeoplePortions people={people} value={who} onChange={setWho} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button variant="primary" className="w-full" disabled={pending || !Object.values(who).some((v) => v > 0)} onClick={log}>
        {t("Log plate")}
      </Button>
    </section>
  );
}
