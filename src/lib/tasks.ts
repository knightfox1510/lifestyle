import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isRepeat, nextDue } from "@/modules/goals/repeat";
import type { Task } from "@/lib/types";

/**
 * After a task is ticked: if it repeats, makes the next copy. spawned_at is set
 * first and only once, so ticking, unticking and ticking again can't make two.
 * Pass ownerId when the client skips row-level security (the widget API).
 */
export async function spawnNextTask(db: SupabaseClient, taskId: string, today: string, ownerId?: string): Promise<boolean> {
  let q = db.from("tasks").update({ spawned_at: new Date().toISOString() }).eq("id", taskId).is("spawned_at", null).not("repeat", "is", null).not("done_at", "is", null);
  if (ownerId) q = q.eq("owner_id", ownerId);
  const { data } = await q.select("*").maybeSingle();
  const t = data as Task | null;
  if (!t || !isRepeat(t.repeat)) return false;
  const { error } = await db.from("tasks").insert({
    owner_id: t.owner_id,
    household_id: t.household_id,
    goal_id: t.goal_id,
    title: t.title,
    est_minutes: t.est_minutes,
    repeat: t.repeat,
    due_date: nextDue(t.repeat, t.due_date, today),
  });
  if (error) {
    // Put the marker back so a later tick can try again.
    await db.from("tasks").update({ spawned_at: null }).eq("id", taskId);
    return false;
  }
  return true;
}
