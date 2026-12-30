"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { saved } from "@/lib/saved";
import type { ActionResult } from "@/lib/types";
import { addDays, todayIn } from "@/lib/dates";
import { dowOf, loadPlan, planDayOn } from "@/lib/recomp";
import { CARDIO_EXTRA, CARDIO_NOTE } from "@/modules/recomp/done";
import { availableEquipment } from "@/modules/recomp/plan";
import { EXERCISE_BY_ID, alternativesFor } from "@/modules/fitness/library";
import { QUICK_KINDS, sameSets, type QuickKind } from "@/modules/fitness/workout";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const setShape = z.object({ weight: z.number().min(0).max(500).nullable(), reps: z.number().int().min(1).max(100) });
const exerciseSchema = z.object({
  ownerId: z.uuid(),
  date: day,
  exerciseId: z.string().max(60),
  sets: z.array(setShape).max(10),
  /** What the screen believed was saved (any of these). Anything else on the server means the screen is out of date. */
  seen: z.array(z.array(setShape).max(40)).max(30),
});

function refresh() {
  for (const p of ["/body", "/my-body", "/fitness", "/"]) refreshModule(p);
}

/**
 * Save one exercise of a day's workout: the sets given replace what was saved for it that day, so saving again
 * (a correction, or a resend after no signal) never doubles. An empty list removes it (undo). Nothing is replaced
 * if what's saved isn't what the screen showed, so an old screen can't overwrite newer numbers.
 */
export async function saveExercise(input: z.input<typeof exerciseSchema>): Promise<ActionResult> {
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the numbers." };
  const { ownerId, date, exerciseId, sets, seen } = parsed.data;
  const e = EXERCISE_BY_ID.get(exerciseId);
  if (!e) return { error: "Unknown exercise." };
  try {
    const session = await requireWrite("fitness", ownerId);
    if (date > todayIn(session.profile.timezone)) return { error: "That day hasn't come yet." };
    const db = session.supabase;
    const { data, error } = await db.from("strength_sets").select("id, weight_kg, reps, logged_by").eq("owner_id", ownerId).eq("performed_on", date).eq("exercise", e.name);
    if (error) return { error: "Couldn't save the sets." };
    const rows = (data ?? []) as { id: string; weight_kg: number | null; reps: number; logged_by: string | null }[];
    const current = rows.map((r) => ({ weight: r.weight_kg === null ? null : Number(r.weight_kg), reps: r.reps }));
    if (sameSets(current, sets)) return { ok: true };
    if (!seen.some((s) => sameSets(current, s))) {
      refresh();
      return { error: "This was changed somewhere else. Showing what's saved now." };
    }
    if (ownerId !== session.userId && rows.some((r) => r.logged_by !== session.userId)) return { error: "Already logged. They can change it from their own phone." };
    if (sets.length) {
      const base = { owner_id: ownerId, household_id: session.household.id, performed_on: date, exercise: e.name, muscle: e.muscle };
      const at = Date.now();
      // New rows first, then the old ones go: a failure part-way never loses what was there.
      saved(await db.from("strength_sets").insert(sets.map((s, i) => ({ ...base, weight_kg: s.weight, reps: s.reps, created_at: new Date(at + i).toISOString() }))));
    }
    if (rows.length) saved(await db.from("strength_sets").delete().in("id", rows.map((r) => r.id)));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true };
}

const finishSchema = z.object({ ownerId: z.uuid(), date: day, title: z.string().trim().min(1).max(100), minutes: z.number().int().min(1).max(600), feel: z.enum(["easy", "right", "hard"]).nullable() });

/**
 * Finish: one gym workout for the day. If the band already sent a gym workout (or one was saved before), that one is
 * updated, so the day is counted once.
 */
export async function finishWorkout(input: z.input<typeof finishSchema>): Promise<ActionResult> {
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return { error: "Couldn't finish: check the time." };
  const { ownerId, date, title, minutes, feel } = parsed.data;
  const intensity = feel === "easy" ? 2 : feel === "hard" ? 5 : feel === "right" ? 3 : null;
  let joined = false;
  try {
    const session = await requireWrite("fitness", ownerId);
    if (date > todayIn(session.profile.timezone)) return { error: "That day hasn't come yet." };
    const db = session.supabase;
    // The band often sends a strength session as an unnamed "other" workout: that one is this session too.
    const { data } = await db.from("workout_logs").select("id, kind, external_id, duration_minutes").eq("owner_id", ownerId).eq("performed_on", date).in("kind", ["gym", "other"]).eq("status", "done").order("created_at").limit(20);
    const found = (data ?? []) as { id: string; kind: string; external_id: string | null; duration_minutes: number | null }[];
    const fromBand = found.filter((x) => x.kind === "other" && x.external_id?.startsWith("hc:") && (x.duration_minutes ?? 0) >= 15).sort((a, b) => Math.abs((a.duration_minutes ?? 0) - minutes) - Math.abs((b.duration_minutes ?? 0) - minutes))[0];
    const existing = found.find((x) => x.kind === "gym") ?? fromBand;
    if (existing) {
      joined = Boolean(existing.external_id);
      saved(await db.from("workout_logs").update({ ...(intensity ? { intensity } : {}), ...(existing.kind === "other" ? { kind: "gym", title } : {}), ...(joined ? {} : { duration_minutes: minutes, title }) }).eq("id", existing.id));
    } else {
      saved(await db.from("workout_logs").insert({ owner_id: ownerId, household_id: session.household.id, performed_on: date, kind: "gym", title, status: "done", duration_minutes: minutes, intensity }));
    }
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: joined ? "Saved, joined with your band's workout." : "Workout saved." };
}

/** A walk or a class done, in one tap. */
export async function quickDone(input: { ownerId: string; date: string; kind: QuickKind; title: string; minutes: number }): Promise<ActionResult> {
  const parsed = z.object({ ownerId: z.uuid(), date: day, kind: z.enum(QUICK_KINDS), title: z.string().trim().min(1).max(100), minutes: z.number().int().min(5).max(300) }).safeParse(input);
  if (!parsed.success) return { error: "Couldn't save." };
  const { ownerId, date, kind, title, minutes } = parsed.data;
  try {
    const session = await requireWrite("fitness", ownerId);
    if (date > todayIn(session.profile.timezone)) return { error: "That day hasn't come yet." };
    // A second tap (or a second open screen) within two minutes is the same workout.
    const { data: again } = await session.supabase.from("workout_logs").select("id").eq("owner_id", ownerId).eq("performed_on", date).eq("kind", kind).eq("title", title).eq("duration_minutes", minutes).gte("created_at", new Date(Date.now() - 120_000).toISOString()).limit(1);
    if (again?.length) return { ok: true, message: "Done. Nice." };
    saved(await session.supabase.from("workout_logs").insert({ owner_id: ownerId, household_id: session.household.id, performed_on: date, kind, title, status: "done", duration_minutes: minutes }));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: "Done. Nice." };
}

/** A cardio routine done. `runId` is made on the phone, so sending it again (after no signal) never doubles it. */
export async function logCircuit(input: { runId: string; ownerId: string; date: string; title: string; minutes: number; routineId?: string }): Promise<ActionResult> {
  const parsed = z.object({ runId: z.uuid(), ownerId: z.uuid(), date: day, title: z.string().trim().min(1).max(100), minutes: z.number().int().min(1).max(600), routineId: z.string().max(40).optional() }).safeParse(input);
  if (!parsed.success) return { error: "Couldn't save." };
  const { runId, ownerId, date, title, minutes, routineId } = parsed.data;
  try {
    const session = await requireWrite("fitness", ownerId);
    if (date > todayIn(session.profile.timezone)) return { error: "That day hasn't come yet." };
    // Planned on top of a gym session, it's an extra; otherwise it's what you did that day.
    const plan = routineId ? await loadPlan(session, ownerId) : null;
    const planned = plan ? planDayOn(plan, date).workout : null;
    const notes = planned?.kind === "strength" && planned.circuits?.includes(routineId!) ? CARDIO_EXTRA : CARDIO_NOTE;
    const { error } = await session.supabase.from("workout_logs").insert({ id: runId, notes, owner_id: ownerId, household_id: session.household.id, performed_on: date, kind: "other", title, status: "done", duration_minutes: minutes });
    if (error && error.code !== "23505") return { error: "Couldn't save." };
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true };
}

/** "Hurts": stop suggesting it (now and when the plan is remade), and put a replacement in this session. */
export async function markHurts(ownerId: string, exerciseId: string, hurts: boolean): Promise<ActionResult> {
  const e = EXERCISE_BY_ID.get(exerciseId);
  if (!e) return { error: "Unknown exercise." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const list = hurts ? [...new Set([...(plan.setup.hurts ?? []), exerciseId])] : (plan.setup.hurts ?? []).filter((x) => x !== exerciseId);
    const have = [...availableEquipment(plan.setup)];
    const week = !hurts ? plan.week : plan.week.map((d) => {
      if (!d.exercises?.some((x) => x.id === exerciseId)) return d;
      const next = alternativesFor(e, have).find((a) => !list.includes(a.id) && !d.exercises!.some((x) => x.id === a.id));
      return { ...d, exercises: next ? d.exercises.map((x) => (x.id === exerciseId ? { ...x, id: next.id, name: next.name } : x)) : d.exercises.filter((x) => x.id !== exerciseId) };
    });
    saved(await session.supabase.from("body_plans").update({ setup: { ...plan.setup, hurts: list }, week }).eq("owner_id", ownerId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: hurts ? "It won't be suggested again. See a doctor or physio if it keeps hurting." : "It can be suggested again." };
}

/** A note kept with an exercise (shown next time), or your gym's bar, plate and dumbbell steps. */
export async function saveWorkoutPrefs(ownerId: string, patch: { note?: { exerciseId: string; text: string }; gym?: { barKg: number; plateKg: number; dumbbellKg: number } }): Promise<ActionResult> {
  const parsed = z.object({
    note: z.object({ exerciseId: z.string().max(60), text: z.string().trim().max(200) }).optional(),
    gym: z.object({ barKg: z.number().min(5).max(30), plateKg: z.number().min(0.25).max(10), dumbbellKg: z.number().min(0.5).max(10) }).optional(),
  }).safeParse(patch);
  if (!parsed.success) return { error: "Check the numbers." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const setup = { ...plan.setup };
    const { note, gym } = parsed.data;
    if (gym) setup.gym = gym;
    if (note) {
      const notes = { ...setup.exerciseNotes };
      if (note.text) notes[note.exerciseId] = note.text; else delete notes[note.exerciseId];
      setup.exerciseNotes = notes;
    }
    saved(await session.supabase.from("body_plans").update({ setup }).eq("owner_id", ownerId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

/** Missed a gym day: do that day's session today (swapped with today's). */
export async function doToday(ownerId: string, from: string): Promise<ActionResult> {
  if (!day.safeParse(from).success) return { error: "Pick a day." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const today = todayIn(session.profile.timezone);
    if (from >= today || from < addDays(today, -6)) return { error: "Only this week's missed session can move to today." };
    const moves = { ...(plan.day_moves ?? {}), [today]: plan.day_moves?.[from] ?? dowOf(from) };
    const swaps = { ...plan.day_swaps };
    delete swaps[today];
    saved(await session.supabase.from("body_plans").update({ day_moves: moves, ...(plan.day_swaps?.[today] ? { day_swaps: swaps } : {}) }).eq("owner_id", ownerId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: "Moved to today." };
}

const choiceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("plan") }),
  z.object({ type: z.literal("day"), dow: z.number().int().min(0).max(6) }),
  z.object({ type: z.literal("session"), session: z.enum(["upper", "lower", "full", "push", "pull", "legs"]) }),
  z.object({ type: z.literal("own") }),
  z.object({ type: z.literal("cardio") }),
  z.object({ type: z.literal("walk") }),
  z.object({ type: z.literal("rest") }),
]);

/** Do something else on one date ("plan" goes back). The week's plan stays as it is. */
export async function changeDay(ownerId: string, date: string, choice: z.input<typeof choiceSchema>): Promise<ActionResult> {
  const parsed = choiceSchema.safeParse(choice);
  if (!parsed.success || !day.safeParse(date).success) return { error: "Couldn't save." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const today = todayIn(session.profile.timezone);
    if (date > today || date < addDays(today, -60)) return { error: "Pick a day." };
    const moves = { ...plan.day_moves };
    const swaps = { ...plan.day_swaps };
    delete moves[date];
    delete swaps[date];
    const c = parsed.data;
    if (c.type === "day") moves[date] = c.dow;
    else if (c.type !== "plan") swaps[date] = c;
    saved(await session.supabase.from("body_plans").update({ day_moves: moves, day_swaps: swaps }).eq("owner_id", ownerId));
  } catch (err) {
    return { error: errorMessage(err) };
  }
  refresh();
  return { ok: true, message: parsed.data.type === "plan" ? "Back to your plan." : "Changed for this day." };
}
