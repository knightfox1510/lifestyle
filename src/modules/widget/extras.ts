/**
 * Optional extra blocks for the phone-widget summary (food, weight, steps,
 * cooking, fitness, coming up). Pure shaping, no I/O. Each block is only
 * built when its section is asked for and its module is on.
 */
import { addDays, dayOfWeek } from "@/lib/dates";
import type { FitnessClass, Occasion, WorkoutLog } from "@/lib/types";
import { classesOn } from "@/modules/fitness/meta";
import { occasionInfo } from "@/modules/occasions/logic";
import { daysUntil } from "@/modules/pantry/match";

export type FoodBlock = { kcal: number; goal: number | null; protein: number; proteinGoal: number | null; carbs: number; fat: number };
export type WeightBlock = { kg: number | null; target: number | null };
export type StepsBlock = { day: string; steps: number | null; sleepMin: number | null; restingHr: number | null };
export type CookingBlock = { plan: { meal: string; title: string }[]; expiring: { name: string; days: number }[] };
export type FitnessBlock = { classes: { id: string; name: string; time: string; status: "done" | "skipped" | null }[] };
export type UpcomingItem = { kind: "maintenance" | "document" | "subscription" | "occasion"; label: string; days: number };

export type Extras = {
  food?: FoodBlock;
  weight?: WeightBlock;
  steps?: StepsBlock;
  cooking?: CookingBlock;
  fitness?: FitnessBlock;
  upcoming?: UpcomingItem[];
};

/** Sections that cost extra queries. Not part of the default call. */
export const EXTRA_SECTIONS = ["food", "weight", "steps", "cooking", "fitness", "upcoming"] as const;
export type ExtraSection = (typeof EXTRA_SECTIONS)[number];

type Entry = { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };

export function buildFood(entries: Entry[], goals: { calories: number | null; protein_g: number | null } | null): FoodBlock {
  const sum = (f: (e: Entry) => number | null) => Math.round(entries.reduce((a, e) => a + Number(f(e) ?? 0), 0));
  return {
    kcal: sum((e) => e.calories),
    goal: goals?.calories ?? null,
    protein: sum((e) => e.protein_g),
    proteinGoal: goals?.protein_g ?? null,
    carbs: sum((e) => e.carbs_g),
    fat: sum((e) => e.fat_g),
  };
}

export function buildFitness(classes: FitnessClass[], logs: Pick<WorkoutLog, "class_id" | "status">[], today: string): FitnessBlock {
  return {
    classes: classesOn(classes, today).map((c) => ({
      id: c.id,
      name: c.name,
      time: c.start_time,
      status: logs.find((l) => l.class_id === c.id)?.status ?? null,
    })),
  };
}

export function buildUpcoming(
  src: {
    maintenance?: { title: string; next_due_on: string | null }[];
    documents?: { title: string; expires_on: string | null }[];
    subscriptions?: { name: string; next_renewal_on: string | null }[];
    occasions?: Occasion[];
  },
  today: string,
  limit = 8,
): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  const add = (kind: UpcomingItem["kind"], label: string, date: string | null) => {
    const days = daysUntil(date, today);
    if (days !== null) items.push({ kind, label, days });
  };
  for (const m of src.maintenance ?? []) add("maintenance", m.title, m.next_due_on);
  for (const d of src.documents ?? []) add("document", `${d.title} expires`, d.expires_on);
  for (const s of src.subscriptions ?? []) add("subscription", `${s.name} renews`, s.next_renewal_on);
  for (const o of src.occasions ?? []) {
    const info = occasionInfo(o, today);
    if (info.inDays !== null && info.inDays <= 30) items.push({ kind: "occasion", label: info.label ? `${o.title} · ${info.label}` : o.title, days: info.inDays });
  }
  return items.sort((a, b) => a.days - b.days).slice(0, limit);
}

export function buildCooking(
  plan: { meal: string; recipe_id: string | null; title: string | null }[],
  titles: Map<string, string>,
  pantry: { name: string; expires_on: string | null }[],
  today: string,
): CookingBlock {
  const order = ["breakfast", "lunch", "snack", "dinner"];
  return {
    plan: plan
      .map((p) => ({ meal: p.meal, title: (p.recipe_id ? titles.get(p.recipe_id) : null) ?? p.title ?? "Recipe" }))
      .sort((a, b) => order.indexOf(a.meal) - order.indexOf(b.meal)),
    expiring: pantry
      .map((p) => ({ name: p.name, days: daysUntil(p.expires_on, today) }))
      .filter((p): p is { name: string; days: number } => p.days !== null && p.days <= 3)
      .sort((a, b) => a.days - b.days)
      .slice(0, 6),
  };
}

const KIND_MODULE: Record<UpcomingItem["kind"], string> = { maintenance: "maintenance", document: "documents", subscription: "subscriptions", occasion: "occasions" };

/** Drops anything whose module the household has switched off. */
export function pruneExtras(e: Extras, enabled: Set<string>): Extras {
  const out: Extras = {};
  if (e.food && enabled.has("food_diary")) out.food = e.food;
  if (e.weight && enabled.has("body_recomp")) out.weight = e.weight;
  if (e.steps && enabled.has("wearables")) out.steps = e.steps;
  if (e.fitness && enabled.has("fitness")) out.fitness = e.fitness;
  if (e.cooking && (enabled.has("recipes") || enabled.has("pantry"))) {
    out.cooking = { plan: enabled.has("recipes") ? e.cooking.plan : [], expiring: enabled.has("pantry") ? e.cooking.expiring : [] };
  }
  if (e.upcoming) {
    const kept = e.upcoming.filter((u) => enabled.has(KIND_MODULE[u.kind]));
    if (["maintenance", "documents", "subscriptions", "occasions"].some((m) => enabled.has(m))) out.upcoming = kept;
  }
  return out;
}

export { addDays, dayOfWeek };
