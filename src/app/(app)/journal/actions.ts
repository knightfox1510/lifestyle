"use server";

import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date"),
  body: z.string().trim().max(5000, "That's longer than 5,000 characters"),
  mood: z.number().int().min(1).max(5).nullable(),
});

/** Saves a day's entry (words and/or mood). An entry with neither is removed. Only your own journal, only up to today. */
export async function saveEntry(input: { date: string; body: string; mood: number | null }): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { date, body, mood } = parsed.data;
  try {
    const session = await requireModule("journal");
    if (date > todayIn(session.profile.timezone)) return { error: "You can't write a day that hasn't happened yet" };
    if (!body && mood === null) {
      const { error } = await session.supabase.from("journal_entries").delete().eq("owner_id", session.userId).eq("entry_date", date);
      if (error) return { error: dbErrorMessage(error, "Couldn't clear the entry.") };
    } else {
      const { error } = await session.supabase.from("journal_entries").upsert({ owner_id: session.userId, entry_date: date, body, mood }, { onConflict: "owner_id,entry_date" });
      if (error) return { error: dbErrorMessage(error, "Couldn't save the entry.") };
    }
    refreshModule("/journal");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
