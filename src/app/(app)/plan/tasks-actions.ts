"use server";

import { saved } from "@/lib/saved";
import { z } from "zod";
import { dbErrorMessage, errorMessage, refreshModule, requireModule } from "@/lib/guards";
import { todayIn } from "@/lib/dates";
import { loadMeetings } from "@/lib/calendar/feed";
import { busyBlocks } from "@/modules/calendar/day";
import { planDay } from "@/modules/goals/plan";
import { isRepeat } from "@/modules/goals/repeat";
import { spawnNextTask } from "@/lib/tasks";
import type { ActionResult, FocusTheme, Task } from "@/lib/types";

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date");
const optDay = z.preprocess(blank, day.nullable());
const optId = z.preprocess(blank, z.string().uuid().nullable());
const startTime = z.preprocess(blank, z.string().regex(/^\d{2}:\d{2}$/, "Pick a valid time").nullable());

const taskSchema = z.object({
  title: z.string().trim().min(1, "Write the task").max(160),
  goal_id: optId,
  est_minutes: z.coerce.number().int().min(5, "At least 5 minutes").max(480, "At most 8 hours"),
  due_date: optDay,
  planned_date: optDay,
  repeat: z.preprocess(blank, z.string().refine(isRepeat, "Pick how often").nullable()),
});

export async function addTask(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = taskSchema.safeParse({ ...Object.fromEntries(form), est_minutes: form.get("est_minutes") || 25 });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("goals");
    const { data, error } = await session.supabase
      .from("tasks")
      .insert({ ...parsed.data, household_id: session.household.id })
      .select("id")
      .single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't save the task.") };
    refreshModule("/plan");
    return { ok: true, message: "Task added.", id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function toggleTask(id: string, done: boolean): Promise<ActionResult> {
  try {
    const session = await requireModule("goals");
    const { data, error } = await session.supabase
      .from("tasks")
      .update({ done_at: done ? new Date().toISOString() : null })
      .eq("id", id)
      .select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't update that task.") };
    if (done) await spawnNextTask(session.supabase, id, todayIn(session.profile.timezone));
    refreshModule("/plan");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

const subSchema = z.object({ parentId: z.string().uuid(), title: z.string().trim().min(1, "Write the step").max(160) });

/** A small step inside a task. One level only; it inherits the task's goal and has no time of its own. */
export async function addSubtask(parentId: string, title: string): Promise<ActionResult> {
  const parsed = subSchema.safeParse({ parentId, title });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireModule("goals");
    const { data: parent } = await session.supabase.from("tasks").select("id, owner_id, household_id, goal_id, parent_id").eq("id", parsed.data.parentId).maybeSingle();
    if (!parent) return { error: "Couldn't find that task." };
    if (parent.parent_id) return { error: "Subtasks can only go one level deep." };
    const { error } = await session.supabase.from("tasks").insert({
      owner_id: parent.owner_id,
      household_id: parent.household_id,
      goal_id: parent.goal_id,
      title: parsed.data.title,
      est_minutes: 5,
      parent_id: parent.id,
    });
    if (error) return { error: dbErrorMessage(error, "Couldn't add the step.") };
    refreshModule("/plan");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const session = await requireModule("goals");
  const { data, error } = await session.supabase.from("tasks").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "Couldn't delete the task." };
  refreshModule("/plan");
  return { ok: true };
}

/** Give a task a day (and optionally a start time), or take it off the day. */
export async function planTask(id: string, date: string | null, start: string | null): Promise<ActionResult> {
  const d = optDay.safeParse(date);
  const s = startTime.safeParse(start);
  if (!d.success || !s.success) return { error: "Pick a valid day and time" };
  try {
    const session = await requireModule("goals");
    const { data, error } = await session.supabase
      .from("tasks")
      .update({ planned_date: d.data, planned_start: d.data ? s.data : null })
      .eq("id", id)
      .select("id");
    if (error || !data?.length) return { error: dbErrorMessage(error, "Couldn't plan that task.") };
    refreshModule("/plan");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Puts a task on today (in the person's own time zone), with no time yet. */
export async function planForToday(id: string): Promise<ActionResult> {
  try {
    const session = await requireModule("goals");
    return planTask(id, todayIn(session.profile.timezone), null);
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/**
 * "Plan my day": fits today's unscheduled tasks into the gaps between meetings
 * (from now on, if it is already today). Tasks that do not fit stay unplanned.
 */
export async function autoPlanToday(): Promise<ActionResult & { placed?: number; left?: number }> {
  try {
    const session = await requireModule("goals");
    const tz = session.profile.timezone;
    const today = todayIn(tz);
    const { data } = await session.supabase.from("tasks").select("*").is("done_at", null).is("parent_id", null).eq("owner_id", session.userId);
    // Candidates: anything unplanned, planned for today, or planned for a day that has passed.
    const open = ((data ?? []) as Task[]).filter((t) => !t.planned_date || t.planned_date <= today);
    const candidates = open.map((t) => (t.planned_date && t.planned_date < today ? { ...t, planned_date: null, planned_start: null } : t));
    const meetings = await loadMeetings(session.supabase, session.userId, tz, today);
    const busy = meetings.connected ? busyBlocks(meetings.meetings, today) : [];
    const [hh, mm] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number);
    const from = Math.max(8 * 60, Math.ceil((hh * 60 + mm + 5) / 5) * 5);
    const { placed, left } = planDay({ tasks: candidates, busy, date: today, from });
    for (const p of placed) {
      const { error } = await session.supabase.from("tasks").update({ planned_date: today, planned_start: p.start }).eq("id", p.taskId);
      if (error) return { error: dbErrorMessage(error, "Couldn't save the plan.") };
    }
    refreshModule("/plan");
    return { ok: true, placed: placed.length, left: left.length };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

// ------------------------------------------------------------------ focus

const focusSchema = z.object({
  goalId: optId,
  taskId: optId,
  minutes: z.coerce.number().int().min(5).max(180),
  theme: z.enum(["climb", "fire"]),
});

/** Starts a focus session. If one is already running, that one is returned instead of starting a second. */
export async function startFocus(input: { goalId: string | null; taskId: string | null; minutes: number; theme: FocusTheme }): Promise<ActionResult> {
  const parsed = focusSchema.safeParse(input);
  if (!parsed.success) return { error: "Pick between 5 and 180 minutes" };
  try {
    const session = await requireModule("goals");
    const { data: running } = await session.supabase.from("focus_sessions").select("id").eq("owner_id", session.userId).is("ended_at", null).limit(1).maybeSingle();
    if (running) {
      refreshModule("/plan");
      return { ok: true, id: running.id, message: "Already focusing." };
    }
    const { goalId, taskId, minutes, theme } = parsed.data;
    const { data, error } = await session.supabase
      .from("focus_sessions")
      .insert({ household_id: session.household.id, goal_id: goalId, task_id: taskId, planned_minutes: minutes, theme })
      .select("id")
      .single();
    if (error || !data) return { error: dbErrorMessage(error, "Couldn't start the session.") };
    refreshModule("/plan");
    return { ok: true, id: data.id };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/** Ends a session: completed when the time ran out, abandoned when stopped early. */
export async function finishFocus(id: string, completed: boolean, markTaskDone = false): Promise<ActionResult> {
  try {
    const session = await requireModule("goals");
    const { data, error } = await session.supabase
      .from("focus_sessions")
      .update({ ended_at: new Date().toISOString(), completed })
      .eq("id", id)
      .eq("owner_id", session.userId)
      .is("ended_at", null)
      .select("task_id")
      .maybeSingle();
    if (error) return { error: dbErrorMessage(error, "Couldn't save the session.") };
    if (data?.task_id && completed && markTaskDone) {
      saved(await session.supabase.from("tasks").update({ done_at: new Date().toISOString() }).eq("id", data.task_id));
      await spawnNextTask(session.supabase, data.task_id, todayIn(session.profile.timezone));
    }
    refreshModule("/plan");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}
