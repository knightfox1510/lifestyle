"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { getSession } from "@/lib/session";
import { MUSCLES, e1rm, exerciseInfo, type Muscle } from "@/modules/body/muscles";
import { isNewRecord } from "@/modules/body/records";
import type { ActionResult } from "@/lib/types";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A new personal best that came with the sets just logged: the app celebrates it. */
export type LiftRecord = { exercise: string; muscle: Muscle; e1rm: number; previous: number; weight: number; reps: number };
type LiftResult = ActionResult & { record?: LiftRecord };

/** The best estimated 1RM for an exercise before now (null if never lifted with a weight). */
async function bestBefore(db: SupabaseClient, ownerId: string, exercise: string): Promise<number | null> {
  const { data } = await db.from("strength_sets").select("weight_kg, reps").eq("owner_id", ownerId).ilike("exercise", exercise.replace(/[%_\\]/g, "\\$&")).not("weight_kg", "is", null).limit(5000);
  let best: number | null = null;
  for (const r of (data ?? []) as { weight_kg: number; reps: number }[]) {
    const est = e1rm(Number(r.weight_kg), r.reps);
    if (est !== null && (best === null || est > best)) best = est;
  }
  return best;
}
const recordOf = (prev: number | null, exercise: string, muscle: Muscle, weight: number | null, reps: number): LiftRecord | undefined => {
  const est = isNewRecord(prev, weight, reps);
  return est !== null && prev !== null && weight !== null ? { exercise, muscle, e1rm: est, previous: prev, weight, reps } : undefined;
};

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const setSchema = z.object({
  ownerId: z.uuid(),
  performed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  exercise: z.string().trim().min(1, "Name the exercise").max(60),
  muscle: z.preprocess(blank, z.enum(MUSCLES).nullable()),
  weight_kg: z.preprocess(blank, z.coerce.number().min(0, "Weight can't be negative").max(500, "That's too heavy").nullable()),
  reps: z.coerce.number({ message: "Enter the reps" }).int().min(1, "At least 1 rep").max(100, "That's a lot of reps"),
  sets: z.coerce.number().int().min(1).max(10).catch(1),
  rpe: z.preprocess(blank, z.coerce.number().min(5).max(10).nullable()),
});

/** Logs one or more identical sets ("3 × 5 at 100 kg"). Known lifts fill in their muscle. */
export async function addSets(_: LiftResult | null, form: FormData): Promise<LiftResult> {
  const parsed = setSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, sets, ...v } = parsed.data;
  const muscle = v.muscle ?? exerciseInfo(v.exercise)?.muscle ?? null;
  if (!muscle) return { error: "Pick the main muscle for this exercise" };
  const name = exerciseInfo(v.exercise)?.name ?? v.exercise;
  let record: LiftRecord | undefined;
  try {
    const session = await requireWrite("fitness", ownerId);
    const prev = await bestBefore(session.supabase, ownerId, name);
    const row = { ...v, exercise: name, muscle, owner_id: ownerId, household_id: session.household.id };
    const { error } = await session.supabase.from("strength_sets").insert(Array.from({ length: sets }, () => row));
    if (error) return { error: "Couldn't save the sets." };
    record = recordOf(prev, name, muscle, v.weight_kg, v.reps);
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/fitness");
  return { ok: true, message: sets === 1 ? "Set logged." : `${sets} sets logged.`, record };
}

export async function deleteSet(id: string): Promise<ActionResult> {
  const session = await getSession();
  const { data: rows, error } = await session.supabase.from("strength_sets").delete().eq("id", id).eq("owner_id", session.userId).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refreshModule("/body");
  refreshModule("/fitness");
  return { ok: true };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Logs again, for `onDate`, every set from an earlier session (same lifts, kilos and reps). */
export async function repeatSession(ownerId: string, fromDate: string, onDate: string): Promise<ActionResult> {
  if (!day.safeParse(fromDate).success || !day.safeParse(onDate).success) return { error: "Invalid date" };
  try {
    const session = await requireWrite("fitness", ownerId);
    const { data } = await session.supabase.from("strength_sets").select("exercise, muscle, weight_kg, reps, rpe, created_at").eq("owner_id", ownerId).eq("performed_on", fromDate).order("created_at").limit(80);
    const rows = (data ?? []) as { exercise: string; muscle: string; weight_kg: number | null; reps: number; rpe: number | null }[];
    if (!rows.length) return { error: "Nothing to repeat from that day." };
    const { error } = await session.supabase.from("strength_sets").insert(rows.map((r) => ({ exercise: r.exercise, muscle: r.muscle, weight_kg: r.weight_kg, reps: r.reps, rpe: r.rpe, performed_on: onDate, owner_id: ownerId, household_id: session.household.id })));
    if (error) return { error: "Couldn't save the sets." };
    refreshModule("/body");
  refreshModule("/fitness");
    return { ok: true, message: `${rows.length} sets logged.` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** One more set like this one, today (or `onDate`), optionally a little heavier. */
export async function addSetLike(setId: string, onDate: string, addKg = 0): Promise<LiftResult> {
  if (!day.safeParse(onDate).success) return { error: "Invalid date" };
  try {
    const s = await getSession();
    const { data } = await s.supabase.from("strength_sets").select("owner_id, exercise, muscle, weight_kg, reps").eq("id", setId).maybeSingle();
    if (!data) return { error: "That set is gone." };
    const r = data as { owner_id: string; exercise: string; muscle: string; weight_kg: number | null; reps: number };
    const session = await requireWrite("fitness", r.owner_id);
    const kg = r.weight_kg === null ? null : Math.min(500, Math.max(0, Number(r.weight_kg) + addKg));
    const prev = await bestBefore(session.supabase, r.owner_id, r.exercise);
    const { error } = await session.supabase.from("strength_sets").insert({ exercise: r.exercise, muscle: r.muscle, weight_kg: kg, reps: r.reps, performed_on: onDate, owner_id: r.owner_id, household_id: session.household.id });
    if (error) return { error: "Couldn't save the set." };
    refreshModule("/body");
  refreshModule("/fitness");
    return { ok: true, message: `${r.exercise}${kg ? ` ${kg} kg` : ""} × ${r.reps} logged.`, record: recordOf(prev, r.exercise, r.muscle as Muscle, kg, r.reps) };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
