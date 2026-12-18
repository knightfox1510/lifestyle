import "server-only";

import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import type { FitnessClass, Occasion } from "@/lib/types";
import { buildCooking, buildFitness, buildFood, buildUpcoming, type ExtraSection, type Extras } from "@/modules/widget/extras";
import type { WidgetCtx } from "./auth";

/**
 * The optional blocks, only for the sections asked for and only for modules the
 * household has on. All queries run together and are scoped to this person or
 * household by hand (the service-role client skips row-level security).
 */
export async function loadExtras(ctx: WidgetCtx, want: Set<ExtraSection>, today: string): Promise<Extras> {
  const { db, userId, householdId, tz } = ctx;
  // Queried alongside the module list, so a switched-off module costs one tiny empty query; pruneExtras drops it afterwards.
  const on = (section: ExtraSection) => want.has(section);
  const none = Promise.resolve({ data: null as unknown });

  const [food, goals, weight, bodyGoal, steps, plan, pantry, classes, logs, maint, docs, subs, occ] = await Promise.all([
    on("food") ? db.from("food_entries").select("eaten_at, calories, protein_g, carbs_g, fat_g").eq("owner_id", userId).gte("eaten_at", startOfLocalDayIso(today)) : none,
    on("food") ? db.from("nutrition_goals").select("calories, protein_g").eq("owner_id", userId).maybeSingle() : none,
    on("weight") ? db.from("body_metrics").select("weight_kg").eq("owner_id", userId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1) : none,
    on("weight") ? db.from("body_goals").select("target_weight_kg").eq("owner_id", userId).maybeSingle() : none,
    on("steps") ? db.from("wearable_daily").select("day, steps, sleep_minutes, resting_hr").eq("owner_id", userId).gte("day", addDays(today, -2)).order("day", { ascending: false }).limit(1) : none,
    on("cooking") ? db.from("meal_plan").select("meal, recipe_id, title").eq("household_id", householdId).eq("plan_date", today) : none,
    on("cooking") ? db.from("pantry_items").select("name, expires_on").eq("household_id", householdId).is("used_up_at", null).lte("expires_on", addDays(today, 3)).order("expires_on").limit(8) : none,
    on("fitness") ? db.from("fitness_classes").select("*").eq("owner_id", userId).eq("active", true) : none,
    on("fitness") ? db.from("workout_logs").select("class_id, status").eq("owner_id", userId).eq("performed_on", today) : none,
    on("upcoming") ? db.from("maintenance_tasks").select("title, next_due_on").eq("household_id", householdId).lte("next_due_on", addDays(today, 30)) : none,
    on("upcoming") ? db.from("documents").select("title, expires_on").eq("household_id", householdId).lte("expires_on", addDays(today, 60)) : none,
    on("upcoming") ? db.from("subscriptions").select("name, next_renewal_on").eq("household_id", householdId).eq("active", true).lte("next_renewal_on", addDays(today, 7)) : none,
    on("upcoming") ? db.from("occasions").select("*").eq("household_id", householdId) : none,
  ]);

  const out: Extras = {};
  if (on("food")) {
    const todays = ((food.data ?? []) as { eaten_at: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }[]).filter((e) => localDate(e.eaten_at, tz) === today);
    out.food = buildFood(todays, goals.data as { calories: number | null; protein_g: number | null } | null);
  }
  if (on("weight")) {
    const kg = (weight.data as { weight_kg: number | null }[] | null)?.[0]?.weight_kg;
    const target = (bodyGoal.data as { target_weight_kg: number | null } | null)?.target_weight_kg;
    out.weight = { kg: kg == null ? null : Number(kg), target: target == null ? null : Number(target) };
  }
  if (on("steps")) {
    const row = (steps.data as { day: string; steps: number | null; sleep_minutes: number | null; resting_hr: number | null }[] | null)?.[0];
    out.steps = { day: row?.day ?? "", steps: row?.steps ?? null, sleepMin: row?.sleep_minutes ?? null, restingHr: row?.resting_hr ?? null };
  }
  if (on("cooking")) {
    const planRows = (plan.data ?? []) as { meal: string; recipe_id: string | null; title: string | null }[];
    const ids = [...new Set(planRows.map((p) => p.recipe_id).filter(Boolean))] as string[];
    const titles = new Map<string, string>();
    if (ids.length) {
      const { data } = await db.from("recipes").select("id, title").eq("household_id", householdId).in("id", ids);
      for (const r of (data ?? []) as { id: string; title: string }[]) titles.set(r.id, r.title);
    }
    out.cooking = buildCooking(planRows, titles, (pantry.data ?? []) as { name: string; expires_on: string | null }[], today);
  }
  if (on("fitness")) out.fitness = buildFitness((classes.data ?? []) as FitnessClass[], (logs.data ?? []) as { class_id: string | null; status: "done" | "skipped" }[], today);
  if (on("upcoming")) {
    out.upcoming = buildUpcoming(
      {
        maintenance: (maint.data ?? []) as { title: string; next_due_on: string | null }[],
        documents: (docs.data ?? []) as { title: string; expires_on: string | null }[],
        subscriptions: (subs.data ?? []) as { name: string; next_renewal_on: string | null }[],
        occasions: (occ.data ?? []) as Occasion[],
      },
      today,
    );
  }
  return out;
}
