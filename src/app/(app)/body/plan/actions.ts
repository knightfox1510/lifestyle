"use server";

import { keepEdits } from "@/modules/recomp/program";
import { saved } from "@/lib/saved";
import { z } from "zod";
import { lateEatenAt } from "@/lib/meal-time";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import type { ActionResult } from "@/lib/types";
import { todayIn, addDays } from "@/lib/dates";
import { ACTIVITIES, DAY_MODES, planTargets, planWeek, stepsForWeek, type Setup } from "@/modules/recomp/plan";
import { dowOf, effectiveTargets, loadPlan, planCheckin, planWeekNo, type CheckinRecord, planDayOn, type BodyPlan } from "@/lib/recomp";
import { MEAL_BY_ID, SLOTS, type Slot } from "@/modules/recomp/meals";
import { EXERCISE_BY_ID } from "@/modules/fitness/library";

const EQUIP = ["dumbbell", "kettlebell", "band", "bar", "bench", "mat", "barbell", "cardio"] as const;
const setupSchema = z.object({
  goal: z.enum(["lose", "gain", "recomp"]),
  pace: z.union([z.literal(0.25), z.literal(0.5), z.literal(0.75)]),
  where: z.array(z.enum(["gym", "home", "outdoors", "classes"])).min(1).max(4),
  equipment: z.array(z.enum(EQUIP)).max(EQUIP.length),
  days: z.number().int().min(2).max(6),
  trainDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  closedDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  time: z.enum(["morning", "lunch", "evening", "any"]).optional(),
  hurts: z.array(z.string().max(60)).max(40).optional(),
  exerciseNotes: z.record(z.string().max(60), z.string().max(200)).optional(),
  gym: z.object({ barKg: z.number().min(5).max(30), plateKg: z.number().min(0.25).max(10), dumbbellKg: z.number().min(0.5).max(10) }).optional(),
  vegDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  fastDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  drinkDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  drinks: z.number().int().min(1).max(6).optional(),
  wakeAt: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  bedAt: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  gymOpen: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  gymClose: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  minutes: z.number().int().min(20).max(90),
  activities: z.array(z.enum(ACTIVITIES)).max(ACTIVITIES.length),
  limits: z.array(z.enum(["knee", "back", "shoulder", "wrist"])).max(4),
  notes: z.string().trim().max(300).optional(),
  diet: z.enum(["any", "vegetarian", "eggetarian", "vegan", "jain", "pescatarian", "non_vegetarian"]).optional(),
  cuisines: z.array(z.enum(["north", "south", "west"])).max(3).optional(),
});
const CUISINE_NAME = { north: "North Indian", south: "South Indian", west: "Maharashtrian / Gujarati" } as const;
const personSchema = z.object({
  sex: z.enum(["female", "male", "other"]).nullable(),
  age: z.number().int().min(16).max(90).nullable(),
  heightCm: z.number().min(120).max(220).nullable(),
  weightKg: z.number().min(30).max(250),
  targetKg: z.number().min(30).max(250).nullable(),
  avgSteps: z.number().int().min(0).max(40000).nullable(),
});

/**
 * Make (or remake) the plan from what the person has. Targets are calculated here, with the safety limits. With
 * `applyFood`, the calories, protein and water become their Food targets too.
 */
export async function savePlan(ownerId: string, raw: { setup: unknown; person: unknown; applyFood: boolean; keepEdits?: boolean }): Promise<ActionResult> {
  const s = setupSchema.safeParse(raw.setup);
  const p = personSchema.safeParse(raw.person);
  if (!s.success || !p.success) return { error: "Check the plan details." };
  if (p.data.age !== null && p.data.age < 18) return { error: "Plans like this are for adults (18+). Please talk to a doctor or coach." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    // A stopped plan counts too: its routines, notes, gym weights and edited days come back with the new one.
    const { data: kept } = await session.supabase.from("body_plans").select("*").eq("owner_id", ownerId).maybeSingle();
    const prev = kept as BodyPlan | null;
    // What was set on the workout screen (exercises that hurt, notes, gym weights) isn't part of this form: keep it.
    const { hurts, exerciseNotes, gym, routines } = prev?.setup ?? {};
    const setup = { ...(s.data as Setup), ...(hurts ? { hurts } : {}), ...(exerciseNotes ? { exerciseNotes } : {}), ...(gym ? { gym } : {}), ...(routines ? { routines } : {}) };
    const targets = planTargets(p.data, setup);
    // Days you edited keep your exercises unless you chose to start afresh; cardio routines stay either way.
    const fresh = planWeek(setup);
    const week = !prev ? fresh : raw.keepEdits === false ? fresh.map((d) => (prev.week[d.dow]?.circuits?.length ? { ...d, circuits: prev.week[d.dow].circuits } : d)) : keepEdits(prev.week, fresh);
    const { error } = await session.supabase.from("body_plans").upsert(
      {
        owner_id: ownerId, household_id: session.household.id, setup, person: p.data, targets, week, active: true,
        overrides: {}, day_modes: prev?.day_modes ?? {},
        // A remake keeps the week count going only if it's a tweak of the same goal.
        started_on: prev?.active && prev.setup.goal === setup.goal ? prev.started_on : todayIn(session.profile.timezone),
      },
      { onConflict: "owner_id" },
    );
    if (error) return { error: "Couldn't save the plan." };
    // Height and sex typed here fill the medical profile where it's empty, so Body (BMI, healthy range) doesn't ask again.
    // Age can't become a date of birth, so that stays with the plan.
    if ((p.data.heightCm || p.data.sex) && session.isModuleEnabled("medical_records") && session.accessTo("medical_records", ownerId) === "write") {
      const { data: mp } = await session.supabase.from("medical_profiles").select("height_cm, sex").eq("owner_id", ownerId).maybeSingle();
      const fill = { ...(p.data.heightCm && mp?.height_cm == null ? { height_cm: p.data.heightCm } : {}), ...(p.data.sex && !mp?.sex ? { sex: p.data.sex } : {}) };
      if (Object.keys(fill).length) {
        if (mp) saved(await session.supabase.from("medical_profiles").update(fill).eq("owner_id", ownerId));
        else if (ownerId === session.userId) await session.supabase.from("medical_profiles").insert({ ...fill, owner_id: ownerId });
      }
    }
    if (p.data.targetKg) await session.supabase.from("body_goals").upsert({ owner_id: ownerId, household_id: session.household.id, target_weight_kg: p.data.targetKg }, { onConflict: "owner_id" });
    if (raw.applyFood && session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) === "write") {
      saved(await session.supabase.from("nutrition_goals").upsert(
        {
          owner_id: ownerId, household_id: session.household.id, calories: targets.kcal, protein_g: targets.protein, water_ml: targets.waterMl, goal: setup.goal,
          ...(setup.diet ? { diet_type: setup.diet } : {}),
          ...(setup.cuisines?.length ? { cuisines: setup.cuisines.map((c) => CUISINE_NAME[c as keyof typeof CUISINE_NAME]) } : {}),
          rationale: `From your Body plan: about ${targets.maintenance} kcal burned a day, ${targets.paceKg} kg a week.`,
        },
        { onConflict: "owner_id" },
      ));
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/");
  return { ok: true, message: "Plan saved." };
}

/** Change one number by hand. Calories never below the plan's safe floor. */
export async function tweakPlan(ownerId: string, raw: unknown): Promise<ActionResult> {
  const t = z.object({ kcal: z.number().int().min(1000).max(5000).optional(), protein: z.number().int().min(40).max(300).optional(), steps: z.number().int().min(1000).max(30000).optional() }).safeParse(raw);
  if (!t.success) return { error: "Check the numbers." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    if (t.data.kcal !== undefined && t.data.kcal < plan.targets.floor) return { error: `${plan.targets.floor} kcal is the least that's safe for you.` };
    const overrides = { ...plan.overrides, ...t.data };
    for (const k of ["kcal", "protein", "steps"] as const) if (overrides[k] === plan.targets[k]) delete overrides[k];
    saved(await session.supabase.from("body_plans").update({ overrides }).eq("owner_id", ownerId));
    if (t.data.kcal || t.data.protein) {
      if (session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) === "write") {
        saved(await session.supabase.from("nutrition_goals").upsert({ owner_id: ownerId, household_id: session.household.id, ...(t.data.kcal ? { calories: t.data.kcal } : {}), ...(t.data.protein ? { protein_g: t.data.protein } : {}) }, { onConflict: "owner_id" }));
      }
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/");
  refreshModule("/targets");
  refreshModule("/wearables");
  return { ok: true, message: "Updated." };
}

/** "Today is different": eating out, travel, unwell… for one day (null clears it). Kept for 3 weeks. */
export async function setDayMode(ownerId: string, date: string, mode: string | null): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (mode !== null && !(DAY_MODES as readonly string[]).includes(mode))) return { error: "Invalid day." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const keep = addDays(todayIn(session.profile.timezone), -21);
    const modes = Object.fromEntries(Object.entries(plan.day_modes ?? {}).filter(([d]) => d >= keep && d !== date));
    if (mode) modes[date] = mode as never;
    // A mode that changes the workout is the newer choice, so it replaces one made with "Change".
    const bare = { ...plan, day_swaps: {} };
    const changes = Boolean(mode) && JSON.stringify(planDayOn(bare, date, mode as never).workout) !== JSON.stringify(planDayOn(bare, date, null).workout);
    const swaps = { ...plan.day_swaps };
    if (changes) delete swaps[date];
    saved(await session.supabase.from("body_plans").update({ day_modes: modes, ...(changes && plan.day_swaps?.[date] ? { day_swaps: swaps } : {}) }).eq("owner_id", ownerId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/body");
  return { ok: true };
}

/**
 * Move one session: swap what two dates do (in the next two weeks). A gym session never lands on a day the gym is
 * closed. Moving a session back to its own day undoes the move.
 */
export async function moveSession(ownerId: string, from: string, to: string): Promise<ActionResult> {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(from) || !iso.test(to) || from === to) return { error: "Pick another day." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const today = todayIn(session.profile.timezone);
    if (from < today || to < today || from > addDays(today, 13) || to > addDays(today, 13)) return { error: "Only the next two weeks can be moved." };
    const moves = Object.fromEntries(Object.entries(plan.day_moves ?? {}).filter(([d]) => d >= today));
    const src = (d: string) => moves[d] ?? dowOf(d);
    const a = src(from), b = src(to);
    const gymOnly = plan.setup.where.includes("gym") && !plan.setup.where.includes("home");
    const closed = new Set(gymOnly ? plan.setup.closedDays ?? [] : []);
    const isGym = (dow: number) => plan.week[dow]?.kind === "strength";
    if ((isGym(a) && closed.has(dowOf(to))) || (isGym(b) && closed.has(dowOf(from)))) return { error: "The gym is closed that day." };
    const set = (d: string, dow: number) => { if (dow === dowOf(d)) delete moves[d]; else moves[d] = dow; };
    set(to, a);
    set(from, b);
    // Moving a session is the newer choice on both dates, so it replaces ones made with "Change".
    const swaps = { ...plan.day_swaps };
    const dropped = Boolean(swaps[from] || swaps[to]);
    delete swaps[from];
    delete swaps[to];
    const { error } = await session.supabase.from("body_plans").update({ day_moves: moves, ...(dropped ? { day_swaps: swaps } : {}) }).eq("owner_id", ownerId);
    if (error) return { error: "Couldn't move it." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/");
  refreshModule("/my-body");
  refreshModule("/fitness");
  return { ok: true, message: "Moved." };
}

/** Delete the plan for good (its week, meals, check-ins and moves). Food targets stay as they are. */
export async function deletePlan(ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const { error } = await session.supabase.from("body_plans").delete().eq("owner_id", ownerId);
    if (error) return { error: "Couldn't delete the plan." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/");
  refreshModule("/my-body");
  return { ok: true, message: "Plan deleted." };
}

/** Stop following the plan (targets stay as they are). */
export async function endPlan(ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite("body_recomp", ownerId);
    saved(await session.supabase.from("body_plans").update({ active: false }).eq("owner_id", ownerId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/");
  return { ok: true, message: "Plan stopped. Your food targets stay as they are." };
}

/** Swap one of today's plan meals (null goes back to the plan's own choice). Kept a week. */
export async function setMealPick(ownerId: string, date: string, slot: string, mealId: string | null): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(SLOTS as string[]).includes(slot) || (mealId !== null && !MEAL_BY_ID.has(mealId))) return { error: "Invalid meal." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const keep = addDays(todayIn(session.profile.timezone), -7);
    const picks = Object.fromEntries(Object.entries(plan.meal_picks ?? {}).filter(([d]) => d >= keep));
    const day = { ...(picks[date] ?? {}) };
    if (mealId) day[slot as Slot] = mealId; else delete day[slot as Slot];
    picks[date] = day;
    const { error } = await session.supabase.from("body_plans").update({ meal_picks: picks }).eq("owner_id", ownerId);
    if (error) return { error: "Couldn't save the swap." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/body");
  return { ok: true };
}

/** Log a plan meal in Food, as planned (its portion, calories and macros). Today only. */
export async function logPlanMeal(ownerId: string, slot: string, mealId: string): Promise<ActionResult> {
  const meal = MEAL_BY_ID.get(mealId);
  if (!meal || !(SLOTS as string[]).includes(slot)) return { error: "Invalid meal." };
  try {
    const session = await requireWrite("food_diary", ownerId);
    const late = await lateEatenAt(session, ownerId, slot);
    const { data, error } = await session.supabase
      .from("food_entries")
      .insert({ owner_id: ownerId, household_id: session.household.id, meal: slot, description: meal.name, quantity: meal.portion.slice(0, 60), calories: meal.kcal, protein_g: meal.protein, carbs_g: meal.carbs, fat_g: meal.fat, source: "manual", notes: "From your Body plan", ...(late ? { eaten_at: late.iso } : {}) })
      .select("id")
      .single();
    if (error) return { error: "Couldn't log it." };
    refreshModule("/food");
    refreshModule("/");
    return { ok: true, id: data.id as string, message: late ? `${meal.name} logged at ${late.time}, your usual ${slot} time; change it on Today.` : `${meal.name} logged.` };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

/**
 * Apply this week's check-in change (worked out again here from the data, never taken from the page): the new
 * calories or steps become the plan's, and calories go to Food too. Recorded with the numbers before, for Undo.
 */
export async function applyCheckin(ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const today = todayIn(session.profile.timezone);
    const c = await planCheckin(session, plan, today);
    if (!c?.change) return { error: "Nothing to change this week." };
    const week = planWeekNo(plan, today);
    const tg = effectiveTargets(plan);
    const stepsNow = plan.overrides.steps ?? stepsForWeek(tg, week);
    const applied: CheckinRecord["applied"] = {};
    const overrides = { ...plan.overrides };
    if (c.change.kcal) { applied.kcal = [tg.kcal, c.change.kcal]; overrides.kcal = c.change.kcal; }
    if (c.change.steps) { applied.steps = [stepsNow, c.change.steps]; overrides.steps = c.change.steps; }
    const checkins = [...(plan.checkins ?? []).filter((x) => x.week !== week), { week, date: today, applied }].slice(-26);
    saved(await session.supabase.from("body_plans").update({ overrides, checkins }).eq("owner_id", ownerId));
    if (c.change.kcal && session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) === "write") {
      saved(await session.supabase.from("nutrition_goals").upsert({ owner_id: ownerId, household_id: session.household.id, calories: c.change.kcal }, { onConflict: "owner_id" }));
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/body");
  return { ok: true, message: "Next week's plan is updated." };
}

/** Undo a week's applied check-in: the numbers go back to what they were. */
export async function undoCheckin(ownerId: string, week: number): Promise<ActionResult> {
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    const rec = plan?.checkins?.find((x) => x.week === week && x.applied);
    if (!plan || !rec?.applied) return { error: "Nothing to undo." };
    const overrides = { ...plan.overrides };
    if (rec.applied.kcal) { if (rec.applied.kcal[0] === plan.targets.kcal) delete overrides.kcal; else overrides.kcal = rec.applied.kcal[0]; }
    if (rec.applied.steps) delete overrides.steps;
    const checkins = (plan.checkins ?? []).filter((x) => x.week !== week);
    saved(await session.supabase.from("body_plans").update({ overrides, checkins }).eq("owner_id", ownerId));
    if (rec.applied.kcal && session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) === "write") {
      saved(await session.supabase.from("nutrition_goals").upsert({ owner_id: ownerId, household_id: session.household.id, calories: rec.applied.kcal[0] }, { onConflict: "owner_id" }));
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/body");
  return { ok: true, message: "Back to how it was." };
}

/** Keep this week's plan as it is (the check-in stops asking until next week). */
export async function dismissCheckin(ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    if (!plan) return { error: "No plan yet." };
    const today = todayIn(session.profile.timezone);
    const week = planWeekNo(plan, today);
    const checkins = [...(plan.checkins ?? []).filter((x) => x.week !== week), { week, date: today, dismissed: true }].slice(-26);
    saved(await session.supabase.from("body_plans").update({ checkins }).eq("owner_id", ownerId));
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/");
  refreshModule("/body");
  return { ok: true };
}

/** Swap one exercise of the plan's session on a weekday for another from the library (kept until the plan is remade). */
export async function swapExercise(ownerId: string, dow: number, from: string, to: string): Promise<ActionResult> {
  const next = EXERCISE_BY_ID.get(to);
  if (!Number.isInteger(dow) || dow < 0 || dow > 6 || !next) return { error: "Pick another exercise." };
  try {
    const session = await requireWrite("body_recomp", ownerId);
    const plan = await loadPlan(session, ownerId);
    const day = plan?.week[dow];
    if (!plan || !day?.exercises?.some((x) => x.id === from)) return { error: "That isn't in your usual session, so it can't be swapped." };
    if (day.exercises.some((x) => x.id === to)) return { error: "That one is already in the session." };
    const week = plan.week.map((d, i) => (i === dow ? { ...d, exercises: d.exercises?.map((x) => (x.id === from ? { ...x, id: next.id, name: next.name } : x)), edited: true } : d));
    const { error } = await session.supabase.from("body_plans").update({ week }).eq("owner_id", ownerId);
    if (error) return { error: "Couldn't swap it." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/my-body");
  refreshModule("/fitness");
  return { ok: true, message: `Swapped for ${next.name}.` };
}
