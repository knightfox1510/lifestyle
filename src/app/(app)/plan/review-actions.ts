"use server";

import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { weekStart } from "@/modules/goals/review";
import type { ActionResult } from "@/lib/types";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const schema = z.object({
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  win: z.preprocess(blank, z.string().trim().max(500, "Keep it under 500 characters").nullable()),
  next_focus: z.preprocess(blank, z.string().trim().max(500, "Keep it under 500 characters").nullable()),
});

/** Saves (or clears) the short reflection on a week's review: one win, and what comes next. */
export async function saveReflection(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { week, win, next_focus } = parsed.data;
  if (weekStart(week) !== week) return { error: "That isn't the start of a week" };
  try {
    const session = await requireModule("goals");
    if (!win && !next_focus) {
      const { error } = await session.supabase.from("weekly_reflections").delete().eq("owner_id", session.userId).eq("week_start", week);
      if (error) return { error: dbErrorMessage(error, "Couldn't clear the reflection.") };
    } else {
      const { error } = await session.supabase.from("weekly_reflections").upsert({ owner_id: session.userId, week_start: week, win, next_focus }, { onConflict: "owner_id,week_start" });
      if (error) return { error: dbErrorMessage(error, "Couldn't save the reflection.") };
    }
    refreshModule("/plan");
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
