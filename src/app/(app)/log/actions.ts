"use server";

import { z } from "zod";
import { refreshModule } from "@/lib/guards";
import { getSession } from "@/lib/session";
import { foodItemSchema, MEALS } from "@/lib/ai/phase2-schemas";
import { BLADDER_TRIGGERS, DRINKS, LEAK_AMOUNTS, WORKOUT_KINDS, type ActionResult } from "@/lib/types";
import { addDays, todayIn } from "@/lib/dates";
import { exerciseInfo } from "@/modules/body/muscles";
import { guessCategory } from "@/modules/groceries/meta";

const at = z.iso.datetime({ offset: true });
const payloadSchema = z.object({
  food: z.array(foodItemSchema.extend({ meal: z.enum(MEALS), at })).max(15),
  drinks: z.array(z.object({ drink: z.enum(DRINKS), volume_ml: z.number().int().min(10).max(3000), caffeinated: z.boolean(), at })).max(15),
  bladder: z.array(z.object({ kind: z.enum(["leak", "urge", "void"]), amount: z.enum(LEAK_AMOUNTS).nullable(), urgency: z.number().int().min(1).max(5).nullable(), triggers: z.array(z.enum(BLADDER_TRIGGERS)).max(6), at })).max(15),
  weight_kg: z.number().min(20).max(350).nullable(),
  lifts: z.array(z.object({ exercise: z.string().trim().min(1).max(60), weight_kg: z.number().min(0).max(500).nullable(), reps: z.number().int().min(1).max(100), sets: z.number().int().min(1).max(10) })).max(10).default([]),
  workouts: z.array(z.object({ kind: z.enum(WORKOUT_KINDS), minutes: z.number().int().min(1).max(600).nullable() })).max(5).default([]),
  tasks: z.array(z.object({ title: z.string().trim().min(1).max(160), when: z.enum(["today", "tomorrow", "later"]) })).max(10).default([]),
  groceries: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
});

/** Saves confirmed quick-log entries into each module the person can write to. */
export async function saveQuickLog(ownerId: string, payload: unknown): Promise<ActionResult> {
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) return { error: "Some entries are invalid." };
  const session = await getSession();
  const can = (k: string) => session.isModuleEnabled(k) && session.accessTo(k, ownerId) === "write";
  const base = { owner_id: ownerId, created_by: session.userId, household_id: session.household.id };
  const done: string[] = [];
  const skipped: string[] = [];
  const { food, drinks, bladder, weight_kg, lifts, workouts, tasks, groceries } = parsed.data;
  const today = todayIn(session.profile.timezone);

  if (food.length) {
    if (can("food_diary")) {
      const { error } = await session.supabase.from("food_entries").insert(food.map(({ at: eaten_at, ...f }) => ({ ...base, ...f, eaten_at, source: "ai_estimate" })));
      if (!error) done.push(`${food.length} food`);
    } else skipped.push("food");
  }
  // Water can be logged with just a "Water intake" share; other drinks and bladder events need the bladder diary.
  const waterOnly = !can("bladder_diary") && (ownerId === session.userId || session.accessTo("water", ownerId) === "write");
  if (waterOnly && drinks.length) {
    const water = drinks.filter((d) => d.drink === "water");
    if (water.length) {
      const { error } = await session.supabase.from("fluid_intake").insert(water.map(({ at: occurred_at, ...d }) => ({ ...base, ...d, occurred_at })));
      if (!error) done.push(`${water.length} water`);
    }
    if (water.length < drinks.length) skipped.push("other drinks");
  }
  if (bladder.length || (drinks.length && !waterOnly)) {
    if (can("bladder_diary")) {
      if (drinks.length) {
        const { error } = await session.supabase.from("fluid_intake").insert(drinks.map(({ at: occurred_at, ...d }) => ({ ...base, ...d, occurred_at })));
        if (!error) done.push(`${drinks.length} drink${drinks.length === 1 ? "" : "s"}`);
      }
      if (bladder.length) {
        const { error } = await session.supabase.from("bladder_events").insert(bladder.map(({ at: occurred_at, ...b }) => ({ ...base, ...b, amount: b.kind === "leak" ? b.amount : null, occurred_at })));
        if (!error) done.push(`${bladder.length} bladder`);
      }
    } else skipped.push("drinks/bladder");
  }
  if (weight_kg !== null) {
    if (can("body_recomp")) {
      const { error } = await session.supabase.from("body_metrics").insert({ ...base, weight_kg });
      if (!error) done.push("weight");
    } else skipped.push("weight");
  }

  if (lifts.length) {
    // Known lifts only: the muscle comes from the lift (an unknown name needs the form to pick one).
    const known = lifts.map((l) => ({ l, info: exerciseInfo(l.exercise) })).filter((x) => x.info);
    if (can("fitness") && known.length) {
      const rows = known.flatMap(({ l, info }) => Array.from({ length: l.sets }, () => ({ owner_id: ownerId, household_id: session.household.id, performed_on: today, exercise: info!.name, muscle: info!.muscle, weight_kg: l.weight_kg, reps: l.reps })));
      const { error } = await session.supabase.from("strength_sets").insert(rows);
      if (!error) done.push(`${rows.length} set${rows.length === 1 ? "" : "s"}`);
    }
    if (!can("fitness")) skipped.push("lifts");
    else if (known.length < lifts.length) skipped.push("lifts with unknown names (log them under Strength)");
  }
  if (workouts.length) {
    if (can("fitness")) {
      const { error } = await session.supabase.from("workout_logs").insert(workouts.map((w) => ({ owner_id: ownerId, household_id: session.household.id, performed_on: today, kind: w.kind, title: w.kind[0].toUpperCase() + w.kind.slice(1), status: "done", duration_minutes: w.minutes })));
      if (!error) done.push(`${workouts.length} workout${workouts.length === 1 ? "" : "s"}`);
    } else skipped.push("workouts");
  }
  // Tasks and the grocery list are the signed-in person's own (or the household's).
  if (tasks.length) {
    if (session.isModuleEnabled("goals") && ownerId === session.userId) {
      const { error } = await session.supabase.from("tasks").insert(tasks.map((x) => ({ title: x.title, household_id: session.household.id, est_minutes: 25, planned_date: x.when === "today" ? today : x.when === "tomorrow" ? addDays(today, 1) : null })));
      if (!error) done.push(`${tasks.length} task${tasks.length === 1 ? "" : "s"}`);
    } else skipped.push("tasks");
  }
  if (groceries.length) {
    if (session.isModuleEnabled("groceries")) {
      const { error } = await session.supabase.from("grocery_items").insert(groceries.map((name) => ({ id: crypto.randomUUID(), name, household_id: session.household.id, created_by: session.userId, category: guessCategory(name) })));
      if (!error) done.push(`${groceries.length} to the grocery list`);
    } else skipped.push("groceries");
  }

  for (const p of ["/food", "/bladder", "/body", "/fitness", "/plan", "/groceries"]) refreshModule(p);
  if (!done.length) return { error: skipped.length ? `Those features are off or not shared: ${skipped.join(", ")}.` : "Nothing was saved." };
  return { ok: true, message: `Logged ${done.join(", ")}.${skipped.length ? ` Skipped ${skipped.join(", ")} (feature off).` : ""}` };
}
