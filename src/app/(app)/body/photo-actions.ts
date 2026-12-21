"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireModule } from "@/lib/guards";
import type { ActionResult } from "@/lib/types";

const BUCKET = "body-photos";
const photoSchema = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/, "That upload didn't work. Try again."),
  taken_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  pose: z.enum(["front", "side", "back"]).catch("front"),
  weight_kg: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(20).max(350).nullable()),
  note: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().trim().max(200).nullable()),
});

/** Saves a progress photo you just uploaded. Only ever your own: photos are never shared. */
export async function addProgressPhoto(input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = photoSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("body_recomp");
    if (!parsed.data.path.startsWith(`${session.userId}/`)) return { error: "That upload didn't work. Try again." };
    const { error } = await session.supabase.from("progress_photos").insert({ ...parsed.data, owner_id: session.userId, household_id: session.household.id });
    if (error) {
      await session.supabase.storage.from(BUCKET).remove([parsed.data.path]);
      return { error: "Couldn't save the photo." };
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  return { ok: true, message: "Photo saved. Only you can see it." };
}

export async function deleteProgressPhoto(id: string) {
  const session = await requireModule("body_recomp");
  const { data } = await session.supabase.from("progress_photos").delete().eq("id", id).eq("owner_id", session.userId).select("path").maybeSingle();
  if (data?.path) await session.supabase.storage.from(BUCKET).remove([data.path]);
  refreshModule("/body");
}
