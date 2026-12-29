/** The plate being built in the add sheet: several foods, adjusted, then logged once. */
import { fromEntry, scale, type Nutrients } from "@/modules/nutrition/nutrients";
import { entryMeasure, toMeasure, withKatori } from "@/modules/nutrition/amount";
import type { Unit } from "@/modules/nutrition/measures";
import type { RecentFood } from "./quick-search";

export type PlateItem = {
  id: number;
  name: string;
  /** Measures for a standard katori. */
  units: Unit[];
  unit: string;
  amount: number;
  /** `nutrients` are for `base` grams (1 for a food with no weight). */
  nutrients: Nutrients;
  base: number;
  weighed: boolean;
  accuracy: "calculated" | "label" | "estimated";
  irritants: string[];
  recipe_id?: string | null;
  dish_id?: string | null;
};

export function fromRecent(r: RecentFood): Omit<PlateItem, "id"> {
  const m = entryMeasure({ grams: r.grams ?? null, quantity: r.quantity, measure: r.measure ?? null });
  return {
    name: r.description,
    units: m.units,
    unit: m.unit,
    amount: m.amount,
    nutrients: fromEntry({ calories: r.calories, protein_g: r.protein_g ?? null, carbs_g: r.carbs_g ?? null, fat_g: r.fat_g ?? null, fiber_g: r.fiber_g ?? null, micros: r.micros ?? {} }),
    base: m.base,
    weighed: Boolean(r.grams),
    accuracy: r.accuracy ?? "estimated",
    irritants: r.irritants ?? [],
    recipe_id: r.recipe_id ?? null,
    dish_id: r.dish_id ?? null,
  };
}

/** The unit sized to your katori, the grams and the numbers for what's on the plate. */
export function plated(item: PlateItem, katori: number) {
  const units = withKatori(item.units, katori);
  const unit = units.find((u) => u.key === item.unit) ?? units[0];
  const grams = item.amount * unit.grams;
  return { units, unit, grams, nutrients: scale(item.nutrients, grams / item.base), measure: toMeasure(units, unit.key, item.amount) };
}
