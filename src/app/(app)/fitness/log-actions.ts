"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { getSession } from "@/lib/session";
import { saved } from "@/lib/saved";
import type { ActionResult } from "@/lib/types";
import { todayIn, zonedIso } from "@/lib/dates";
import { loadPlan, planDayOn } from "@/lib/recomp";
import type { AppSession } from "@/lib/session";
import { TREADMILL, treadmillKcal, treadmillKind, treadmillMinutes, type Segment, type Treadmill } from "@/modules/fitness/treadmill";
import { routinesOf } from "@/modules/fitness/circuit";
import { STEP_WALK } from "@/modules/fitness/log";
import { QUICK_KINDS } from "@/modules/fitness/workout";
import { sessionDone, type DoneLog } from "@/modules/recomp/done";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

function refresh() {
  for (const p of ["/body", "/my-body", "/fitness", "/"]) refreshModule(p);
}

const segments = z.array(z.object({ minutes: z.number().int().min(1).max(180), speed: z.number().min(1).max(20), incline: z.number().min(0).max(30) })).min(1).max(TREADMILL.segments);

/** A treadmill session as a workout row. The calories use your latest weight. */
async function treadmillRow(session: AppSession, list: Segment[]) {
  const { data } = await session.supabase.from("body_metrics").select("weight_kg").eq("owner_id", session.userId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1);
  const weight = data?.[0]?.weight_kg ? Number(data[0].weight_kg) : null;
  const kind = treadmillKind(list);
  return { kind, title: kind === "run" ? "Treadmill run" : "Treadmill walk", duration_minutes: Math.min(600, treadmillMinutes(list)), treadmill: { segments: list, kcal: treadmillKcal(list, weight) } };
}

/** What the "Add workout" screen offers for a day: your routines and what the plan has. */
export async function getAddWorkout(date?: string) {
  const session = await getSession();
  if (!session.isModuleEnabled("fitness")) return null;
  const me = session.userId;
  const today = todayIn(session.profile.timezone);
  const on = date && day.safeParse(date).success && date <= today ? date : today;
  const [plan, logs, lifts, walked] = await Promise.all([
    session.isModuleEnabled("body_recomp") ? loadPlan(session, me) : Promise.resolve(null),
    session.supabase.from("workout_logs").select("kind, duration_minutes, notes, external_id").eq("owner_id", me).eq("performed_on", on).eq("status", "done").limit(100),
    session.supabase.from("strength_sets").select("performed_on").eq("owner_id", me).eq("performed_on", on).limit(1),
    session.supabase.from("workout_logs").select("treadmill").eq("owner_id", me).not("treadmill", "is", null).order("created_at", { ascending: false }).limit(1),
  ]);
  const w = plan ? planDayOn(plan, on).workout : null;
  return {
    ownerId: me,
    today,
    date: on,
    routines: routinesOf(plan?.setup.routines),
    /** Your last treadmill session, to start from. */
    treadmill: (walked.data?.[0]?.treadmill as Treadmill | undefined)?.segments ?? null,
    planned: w && w.kind !== "rest" ? { title: w.title, kind: w.kind, activity: w.activity ?? null, minutes: w.minutes, done: sessionDone(w, { lifted: Boolean(lifts.data?.length), logs: (logs.data ?? []) as DoneLog[] }) } : null,
  };
}

const addSchema = z.object({
  ownerId: z.uuid(),
  date: day,
  kind: z.enum(QUICK_KINDS),
  title: z.string().trim().min(1).max(100),
  minutes: z.number().int().min(1).max(600),
  time: clockTime.nullish(),
  /** A walk for the step goal; the day's step walks are then quiet until this minute. */
  stepWalk: z.boolean().optional(),
  /** A treadmill session: its parts decide the type, name and minutes. */
  treadmill: segments.optional(),
});

export async function addWorkout(input: z.input<typeof addSchema>): Promise<ActionResult> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { error: "Couldn't save." };
  const { ownerId, date, time, stepWalk, treadmill } = parsed.data;
  let { kind, title, minutes } = parsed.data as { kind: string; title: string; minutes: number };
  try {
    const session = await requireWrite("fitness", ownerId);
    const tz = session.profile.timezone;
    if (date > todayIn(tz)) return { error: "That day hasn't come yet." };
    const run = treadmill ? await treadmillRow(session, treadmill) : null;
    if (run) ({ kind, title, duration_minutes: minutes } = run);
    // A second tap (or a second open screen) within two minutes is the same workout.
    const { data: again } = await session.supabase.from("workout_logs").select("id").eq("owner_id", ownerId).eq("performed_on", date).eq("kind", kind).eq("title", title).eq("duration_minutes", minutes).gte("created_at", new Date(Date.now() - 120_000).toISOString()).limit(1);
    if (again?.length) return { ok: true, message: "Done. Nice." };
    saved(await session.supabase.from("workout_logs").insert({ owner_id: ownerId, household_id: session.household.id, performed_on: date, kind, title, status: "done", duration_minutes: minutes, started_at: time ? zonedIso(date, time, tz) : null, notes: stepWalk ? STEP_WALK : null, ...(run ? { treadmill: run.treadmill } : {}) }));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: "Done. Nice." };
}

/** Change how long a logged workout took, or when it was. */
export async function editWorkout(input: { id: string; minutes: number | null; time: string | null; treadmill?: Segment[] }): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid(), minutes: z.number().int().min(1).max(600).nullable(), time: clockTime.nullable(), treadmill: segments.optional() }).safeParse(input);
  if (!parsed.success) return { error: "Enter between 1 and 600 minutes." };
  const { id, minutes, time, treadmill } = parsed.data;
  try {
    const session = await getSession();
    const { data: row } = await session.supabase.from("workout_logs").select("performed_on").eq("id", id).eq("owner_id", session.userId).maybeSingle();
    if (!row) return { error: "Couldn't save." };
    const change = { ...(minutes ? { duration_minutes: minutes } : {}), ...(time ? { started_at: zonedIso(row.performed_on, time, session.profile.timezone) } : {}), ...(treadmill ? await treadmillRow(session, treadmill) : {}) };
    if (Object.keys(change).length) saved(await session.supabase.from("workout_logs").update(change).eq("id", id).eq("owner_id", session.userId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

/** Don't suggest another step walk before this time today: you've taken it, or you're skipping it. */
export async function quietWalks(until: number): Promise<ActionResult> {
  const parsed = z.number().int().min(0).max(1440).safeParse(until);
  if (!parsed.success) return { error: "Couldn't save." };
  try {
    const session = await getSession();
    const plan = await loadPlan(session, session.userId);
    if (!plan) return { ok: true };
    saved(await session.supabase.from("body_plans").update({ setup: { ...plan.setup, walkQuiet: { date: todayIn(session.profile.timezone), until: parsed.data } } }).eq("owner_id", session.userId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true };
}
