import "server-only";

import type { AppSession } from "@/lib/session";
import type { Part, Step } from "@/modules/routines";

export type Routine = { id: string; name: string; emoji: string | null; part: Part; steps: Step[]; done: string[] };

/** Your routines with today's progress (none on a database without the routines tables). */
export async function loadRoutines(session: AppSession, today: string): Promise<Routine[]> {
  const [{ data: rs, error }, { data: runs }] = await Promise.all([
    session.supabase.from("routines").select("id, name, emoji, part, steps").eq("owner_id", session.userId).order("sort").order("created_at"),
    session.supabase.from("routine_runs").select("routine_id, done").eq("owner_id", session.userId).eq("run_date", today),
  ]);
  if (error) return [];
  const done = new Map(((runs ?? []) as { routine_id: string; done: string[] }[]).map((r) => [r.routine_id, r.done]));
  return ((rs ?? []) as Omit<Routine, "done">[]).map((r) => ({ ...r, done: done.get(r.id) ?? [] }));
}
