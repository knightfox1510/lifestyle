"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import type { ActionResult } from "@/lib/types";
import { localTime, todayIn, zonedIso } from "@/lib/dates";
import { MOVABLE } from "@/lib/day-log";
import { getSession } from "@/lib/session";

const schema = z.object({
  kind: z.enum(["food", "water", "dose", "weight", "workout"]),
  ids: z.array(z.uuid()).min(1).max(50),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

/**
 * "When?": move something you logged to the time it really happened, on the same day. A group of drinks moves
 * together (keeping the gaps between them). Not later than now.
 */
export async function moveLogTime(input: { kind: string; ids: string[]; date: string; time: string }): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Pick a time." };
  const { kind, ids, date, time } = parsed.data;
  const [table, column, module] = MOVABLE[kind];
  try {
    // Water is always yours to log (it isn't a feature that can be off); the rest need their feature.
    const session = module ? await requireWrite(module, (await getSession()).userId) : await getSession();
    const tz = session.profile.timezone;
    const today = todayIn(tz);
    if (date > today || (date === today && time > localTime(new Date(), tz))) return { error: "That's later than now." };
    // A workout may not have a start time yet, so it's set outright.
    if (kind === "workout") {
      const { data: rows, error } = await session.supabase.from(table).update({ [column]: zonedIso(date, time, tz) }).in("id", ids).eq("owner_id", session.userId).select("id");
      if (error || !rows?.length) return { error: "Couldn't change the time." };
    } else {
      const { data } = await session.supabase.from(table).select(`id, ${column}`).eq("owner_id", session.userId).in("id", ids);
      const rows = ((data ?? []) as unknown as Record<string, string>[]).sort((a, b) => Date.parse(a[column]) - Date.parse(b[column]));
      if (!rows.length) return { error: "That entry couldn't be found." };
      const delta = Date.parse(zonedIso(date, time, tz)) - Date.parse(rows[0][column]);
      for (const r of rows) {
        const { error } = await session.supabase.from(table).update({ [column]: new Date(Date.parse(r[column]) + delta).toISOString() }).eq("id", r.id).eq("owner_id", session.userId);
        if (error) return { error: "Couldn't change the time." };
      }
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/food");
  refreshModule("/my-body");
  return { ok: true, message: `Moved to ${time}.` };
}
