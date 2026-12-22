"use server";

import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import { afterUndo, nextAssignee, nextDueAfter } from "@/modules/chores/logic";
import type { ActionResult, Chore, ChoreLog } from "@/lib/types";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const choreSchema = z.object({
  name: z.string().trim().min(1, "Name the chore").max(100),
  emoji: z.preprocess(blank, z.string().trim().max(8).nullable()),
  every_days: z.coerce.number({ message: "Enter how often" }).int().min(1, "At least every day").max(365, "At most once a year"),
  points: z.coerce.number({ message: "Enter the points" }).int().min(1, "At least 1 point").max(10, "At most 10 points"),
  assign: z.enum(["anyone", "alternate"]).catch("anyone"),
});

export async function addChore(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = choreSchema.safeParse({ ...Object.fromEntries(form), every_days: form.get("every_days") || 7, points: form.get("points") || 1 });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("chores");
    const today = todayIn(session.profile.timezone);
    const { data, error } = await session.supabase
      .from("chores")
      .insert({ ...parsed.data, household_id: session.household.id, assigned_to: parsed.data.assign === "alternate" ? session.userId : null, next_due_on: today })
      .select("id")
      .single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't save the chore.") };
    refreshModule("/chores");
    return { ok: true, message: "Chore added.", id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function updateChore(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = choreSchema.omit({ assign: true }).safeParse(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? "" : v])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("chores");
    const { data, error } = await session.supabase.from("chores").update(parsed.data).eq("id", id).select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't save the changes.") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/chores");
  return { ok: true, message: "Saved." };
}

export type DoneResult = ActionResult & { points?: number; logId?: string };

/** Records that you did a chore today, schedules the next time, and hands the turn on if it alternates. */
export async function completeChore(id: string): Promise<DoneResult> {
  try {
    const session = await requireModule("chores");
    const { data } = await session.supabase.from("chores").select("*").eq("id", id).maybeSingle();
    if (!data) return { error: "Couldn't find that chore" };
    const chore = data as Chore;
    const today = todayIn(session.profile.timezone);
    const { data: log, error } = await session.supabase
      .from("chore_log")
      .insert({ chore_id: chore.id, household_id: chore.household_id, points: chore.points, done_on: today })
      .select("id")
      .single();
    if (error || !log) return { error: dbErrorMessage(error, "Couldn't record that.") };
    const { error: e2 } = await session.supabase
      .from("chores")
      .update({ last_done_on: today, next_due_on: nextDueAfter(today, chore.every_days), assigned_to: nextAssignee(chore, session.members.map((m) => m.user_id), session.userId) })
      .eq("id", chore.id);
    if (e2) return { error: dbErrorMessage(e2, "Recorded, but couldn't schedule the next time.") };
    refreshModule("/chores");
    return { ok: true, points: chore.points, logId: log.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Takes back one of your own completions and puts the chore back as it was. */
export async function undoChore(logId: string): Promise<ActionResult> {
  try {
    const session = await requireModule("chores");
    const { data: gone, error } = await session.supabase.from("chore_log").delete().eq("id", logId).eq("done_by", session.userId).select("*").maybeSingle();
    if (error || !gone) return { error: dbErrorMessage(error, "You can only undo your own.") };
    const entry = gone as ChoreLog;
    const [{ data: c }, { data: rest }] = await Promise.all([
      session.supabase.from("chores").select("*").eq("id", entry.chore_id).maybeSingle(),
      session.supabase.from("chore_log").select("done_on").eq("chore_id", entry.chore_id),
    ]);
    if (c) {
      const chore = c as Chore;
      const back = afterUndo(chore, (rest ?? []) as { done_on: string }[]);
      // The turn goes back to whoever it was for: the person who undid it.
      const { error } = await session.supabase.from("chores").update({ ...back, assigned_to: chore.assign === "alternate" ? entry.done_by : chore.assigned_to }).eq("id", chore.id);
      if (error) return { error: "Undone, but the chore's next date didn't update. Refresh and check it." };
    }
    refreshModule("/chores");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function archiveChore(id: string): Promise<ActionResult> {
  const session = await requireModule("chores");
  const { data, error } = await session.supabase.from("chores").update({ archived_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't stop the chore." };
  refreshModule("/chores");
  return { ok: true };
}

export async function deleteChore(id: string): Promise<ActionResult> {
  const session = await requireModule("chores");
  const { data, error } = await session.supabase.from("chores").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't delete the chore." };
  refreshModule("/chores");
  return { ok: true };
}
