"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { STEP_KINDS, TEMPLATES } from "@/modules/routines";
import type { ActionResult } from "@/lib/types";

const step = z.object({
  key: z.string().regex(/^[a-z0-9]{1,20}$/),
  kind: z.enum(STEP_KINDS),
  label: z.string().trim().min(1).max(80),
  ml: z.number().int().min(50).max(1500).optional(),
  minutes: z.number().int().min(1).max(60).optional(),
  habitId: z.uuid().optional(),
});
const routine = z.object({
  name: z.string().trim().min(1, "Name it").max(60),
  emoji: z.string().max(8).nullable().optional(),
  part: z.enum(["morning", "evening", "any"]),
  steps: z.array(step).min(1, "Add at least one step").max(12, "Twelve steps at most"),
});

const refresh = () => { revalidatePath("/routines"); revalidatePath("/"); };

/** Start from a template ("morning" / "evening"). */
export async function addRoutineFromTemplate(which: "morning" | "evening"): Promise<ActionResult> {
  const t = TEMPLATES[which];
  if (!t) return { error: "Unknown routine." };
  const session = await getSession();
  const { data, error } = await session.supabase.from("routines").insert({ household_id: session.household.id, name: t.name, emoji: t.emoji, part: t.part, steps: t.steps }).select("id").single();
  if (error || !data) return { error: "Couldn't add it. Run the latest database update in Supabase if this keeps happening." };
  refresh();
  return { ok: true, message: `${t.name} routine added.`, id: data.id };
}

export async function saveRoutine(id: string, input: unknown): Promise<ActionResult> {
  const parsed = routine.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const session = await getSession();
  const { data, error } = await session.supabase.from("routines").update(parsed.data).eq("id", id).eq("owner_id", session.userId).select("id");
  if (error || !data?.length) return { error: "Couldn't save it." };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteRoutine(id: string): Promise<ActionResult> {
  const session = await getSession();
  const { data, error } = await session.supabase.from("routines").delete().eq("id", id).eq("owner_id", session.userId).select("id");
  if (error || !data?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refresh();
  return { ok: true, message: "Routine deleted." };
}

/** Tick (or untick) one step of today's run. The step's own logging happens in its feature. */
export async function markStep(routineId: string, date: string, key: string, done: boolean): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[a-z0-9]{1,20}$/.test(key)) return { error: "Invalid step." };
  const session = await getSession();
  const { data: cur } = await session.supabase.from("routine_runs").select("done").eq("routine_id", routineId).eq("run_date", date).maybeSingle();
  const set = new Set<string>((cur?.done as string[] | undefined) ?? []);
  if (done) set.add(key);
  else set.delete(key);
  const { error } = await session.supabase.from("routine_runs").upsert({ routine_id: routineId, run_date: date, done: [...set], updated_at: new Date().toISOString() }, { onConflict: "routine_id,run_date" });
  if (error) return { error: "Couldn't save that step." };
  revalidatePath("/");
  return { ok: true };
}
