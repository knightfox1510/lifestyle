"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { getSession } from "@/lib/session";
import { MUSCLES, exerciseInfo } from "@/modules/body/muscles";
import type { ActionResult } from "@/lib/types";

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
export async function addSets(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = setSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, sets, ...v } = parsed.data;
  const muscle = v.muscle ?? exerciseInfo(v.exercise)?.muscle ?? null;
  if (!muscle) return { error: "Pick the main muscle for this exercise" };
  const name = exerciseInfo(v.exercise)?.name ?? v.exercise;
  try {
    const session = await requireWrite("fitness", ownerId);
    const row = { ...v, exercise: name, muscle, owner_id: ownerId, household_id: session.household.id };
    const { error } = await session.supabase.from("strength_sets").insert(Array.from({ length: sets }, () => row));
    if (error) return { error: "Couldn't save the sets." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  return { ok: true, message: sets === 1 ? "Set logged." : `${sets} sets logged.` };
}

export async function deleteSet(id: string) {
  const session = await getSession();
  await session.supabase.from("strength_sets").delete().eq("id", id).eq("owner_id", session.userId);
  refreshModule("/body");
}
