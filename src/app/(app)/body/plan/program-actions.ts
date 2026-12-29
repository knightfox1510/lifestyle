"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { saved } from "@/lib/saved";
import type { ActionResult } from "@/lib/types";
import { loadPlan } from "@/lib/recomp";
import { getSession } from "@/lib/session";
import { EXERCISE_BY_ID } from "@/modules/fitness/library";
import { LIMITS, routinesOf, type Routine } from "@/modules/fitness/circuit";
import { editDay } from "@/modules/recomp/program";

const dow = z.number().int().min(0).max(6);
const between = ([min, max]: readonly [number, number]) => z.number().int().min(min).max(max);
const routineSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1, "Give the routine a name.").max(60),
  work: between(LIMITS.work),
  rest: between(LIMITS.rest),
  roundRest: between(LIMITS.roundRest),
  rounds: between(LIMITS.rounds),
  moves: z.array(z.object({ name: z.string().trim().min(1).max(60), work: between(LIMITS.work).optional() })).min(1, "Add at least one move.").max(LIMITS.moves),
});
const daySchema = z.object({
  exercises: z.array(z.object({ id: z.string().max(60), sets: z.number().int().min(1).max(8), reps: z.string().trim().min(1).max(12) })).max(15),
  circuits: z.array(z.string().max(40)).max(5),
});

function refresh() {
  for (const p of ["/body", "/my-body", "/fitness", "/"]) refreshModule(p);
}

/** Your own plan only. */
async function mine() {
  const { userId } = await getSession();
  const session = await requireWrite("body_recomp", userId);
  return { session, plan: await loadPlan(session, userId) };
}

/** One weekday's exercises and cardio routines, every week from now. */
export async function saveDay(day: number, input: z.input<typeof daySchema>): Promise<ActionResult> {
  const d = dow.safeParse(day);
  const parsed = daySchema.safeParse(input);
  if (!d.success || !parsed.success) return { error: "Check the numbers." };
  const { exercises, circuits } = parsed.data;
  if (exercises.some((x) => !EXERCISE_BY_ID.has(x.id))) return { error: "Unknown exercise." };
  if (new Set(exercises.map((x) => x.id)).size !== exercises.length) return { error: "An exercise is in the list twice." };
  try {
    const { session, plan } = await mine();
    if (!plan) return { error: "No plan yet." };
    const known = new Set(routinesOf(plan.setup.routines).map((r) => r.id));
    const week = plan.week.map((w, i) => (i === d.data ? { ...editDay(w, exercises, plan.setup), circuits: circuits.filter((id) => known.has(id)) } : w));
    // The plan's training days follow, so remaking the plan later starts from what you have now.
    const trainDays = week.filter((w) => w.kind === "strength").map((w) => w.dow);
    const setup = trainDays.length >= 2 && trainDays.length <= 6 ? { ...plan.setup, trainDays, days: trainDays.length } : plan.setup;
    saved(await session.supabase.from("body_plans").update({ week, setup }).eq("owner_id", session.userId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

/** Add or change a cardio routine, and the weekdays it's on. */
export async function saveRoutine(input: z.input<typeof routineSchema>, days: number[]): Promise<ActionResult> {
  const parsed = routineSchema.safeParse(input);
  const on = z.array(dow).max(7).safeParse(days);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the numbers." };
  if (!on.success) return { error: "Pick the days again." };
  const routine: Routine = parsed.data;
  try {
    const { session, plan } = await mine();
    if (!plan) return { error: "No plan yet." };
    const list = routinesOf(plan.setup.routines);
    const next = list.some((r) => r.id === routine.id) ? list.map((r) => (r.id === routine.id ? routine : r)) : [...list, routine];
    if (next.length > LIMITS.routines) return { error: "That's the most routines there's room for. Delete one first." };
    const week = plan.week.map((w, i) => {
      const others = (w.circuits ?? []).filter((id) => id !== routine.id);
      return { ...w, circuits: on.data.includes(i) ? [...others, routine.id] : others };
    });
    saved(await session.supabase.from("body_plans").update({ setup: { ...plan.setup, routines: next }, week }).eq("owner_id", session.userId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refresh();
  return { ok: true, message: "Routine saved." };
}

export async function deleteRoutine(id: string): Promise<ActionResult> {
  try {
    const { session, plan } = await mine();
    if (!plan) return { error: "No plan yet." };
    const routines = routinesOf(plan.setup.routines).filter((r) => r.id !== id);
    const week = plan.week.map((w) => (w.circuits ? { ...w, circuits: w.circuits.filter((x) => x !== id) } : w));
    saved(await session.supabase.from("body_plans").update({ setup: { ...plan.setup, routines }, week }).eq("owner_id", session.userId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refresh();
  return { ok: true, message: "Routine deleted." };
}
