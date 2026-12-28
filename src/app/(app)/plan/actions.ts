"use server";

import { saved } from "@/lib/saved";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";
import { parseSteps } from "@/modules/goals/logic";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const date = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date").nullable());
const AREAS = ["work", "health", "money", "family", "learning", "joy"] as const;

const goalSchema = z
  .object({
    title: z.string().trim().min(1, "Name the goal").max(120),
    area: z.enum(AREAS),
    scope: z.enum(["personal", "household"]).catch("personal"),
    why: z.preprocess(blank, z.string().trim().max(500).nullable()),
    start_date: date,
    due_date: date,
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, { message: "The finish line is before the start" });

export async function addGoal(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const steps = parseSteps(String(form.get("steps") ?? ""));
  try {
    const session = await requireModule("goals");
    const today = todayIn(session.profile.timezone);
    const { start_date, ...v } = parsed.data;
    const { data, error } = await session.supabase
      .from("goals")
      .insert({ ...v, start_date: start_date ?? today, household_id: session.household.id })
      .select("id")
      .single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't save the goal.") };
    if (steps.length) {
      const { error: e2 } = await session.supabase.from("goal_milestones").insert(steps.map((title, position) => ({ goal_id: data.id, title, position })));
      if (e2) return { error: dbErrorMessage(e2, "The goal was saved, but not its steps.") };
    }
    refreshModule("/plan");
    return { ok: true, message: "Goal added.", id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function updateGoal(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? "" : v])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("goals");
    // Whether a goal is shared is set when it's made, so an edit can't flip it.
    const { start_date, scope: _scope, ...v } = parsed.data;
    void _scope;
    const { data, error } = await session.supabase
      .from("goals")
      .update({ ...v, ...(start_date ? { start_date } : {}) })
      .eq("id", id)
      .select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't save the changes.") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/plan");
  return { ok: true, message: "Saved." };
}

export type TickResult = ActionResult & { goalDone?: boolean; done?: number; total?: number };

/**
 * Ticks (or un-ticks) a step. When every step is ticked the goal itself is
 * marked done; un-ticking a step of a finished goal brings it back to active.
 */
export async function toggleMilestone(id: string, done: boolean): Promise<TickResult> {
  try {
    const session = await requireModule("goals");
    const { data: m, error } = await session.supabase
      .from("goal_milestones")
      .update({ done_at: done ? new Date().toISOString() : null })
      .eq("id", id)
      .select("goal_id")
      .maybeSingle();
    if (error || !m) return { error: dbErrorMessage(error, "Couldn't update that step.") };
    const [{ data: all }, { data: g }] = await Promise.all([
      session.supabase.from("goal_milestones").select("done_at").eq("goal_id", m.goal_id),
      session.supabase.from("goals").select("status").eq("id", m.goal_id).maybeSingle(),
    ]);
    const total = all?.length ?? 0;
    const doneCount = (all ?? []).filter((x) => x.done_at).length;
    const allDone = total > 0 && doneCount === total;
    if (g && g.status === "active" && allDone) {
      saved(await session.supabase.from("goals").update({ status: "done", completed_at: new Date().toISOString() }).eq("id", m.goal_id));
    } else if (g && g.status === "done" && !allDone) {
      saved(await session.supabase.from("goals").update({ status: "active", completed_at: null }).eq("id", m.goal_id));
    }
    refreshModule("/plan");
    return { ok: true, goalDone: Boolean(g && g.status === "active" && allDone), done: doneCount, total };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

const stepSchema = z.object({ title: z.string().trim().min(1, "Write the step").max(160), due_date: date });

export async function addMilestone(goalId: string, _: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = stepSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("goals");
    const { data: last } = await session.supabase.from("goal_milestones").select("position").eq("goal_id", goalId).order("position", { ascending: false }).limit(1).maybeSingle();
    const { error } = await session.supabase.from("goal_milestones").insert({ goal_id: goalId, ...parsed.data, position: (last?.position ?? -1) + 1 });
    if (error) return { error: dbErrorMessage(error, "Couldn't add the step.") };
    // A finished goal with a new open step isn't finished any more.
    await session.supabase.from("goals").update({ status: "active", completed_at: null }).eq("id", goalId).eq("status", "done");
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/plan");
  return { ok: true, message: "Step added." };
}

export async function updateMilestone(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = stepSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("goals");
    const { data, error } = await session.supabase.from("goal_milestones").update(parsed.data).eq("id", id).select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't save the changes.") };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/plan");
  return { ok: true, message: "Saved." };
}

export async function deleteMilestone(id: string): Promise<ActionResult> {
  const session = await requireModule("goals");
  const { data: rows, error } = await session.supabase.from("goal_milestones").delete().eq("id", id).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refreshModule("/plan");
  return { ok: true };
}

export async function setGoalStatus(id: string, status: "active" | "paused"): Promise<ActionResult> {
  const session = await requireModule("goals");
  const { error } = await session.supabase.from("goals").update({ status, completed_at: null }).eq("id", id);
  if (error) return { error: "Couldn't save that. Try again." };
  refreshModule("/plan");
  return { ok: true };
}

export async function deleteGoal(id: string) {
  const session = await requireModule("goals");
  saved(await session.supabase.from("goals").delete().eq("id", id).eq("owner_id", session.userId));
  refreshModule("/plan");
  redirect("/plan");
}
