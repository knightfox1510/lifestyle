import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localDate, localTime, startOfLocalDayIso, todayIn } from "@/lib/dates";
import type { DayMode, Person, PlanDay, Setup, Targets } from "@/modules/recomp/plan";
import { avoidTerms } from "@/modules/recomp/avoid";
import { dayMeals, type DayRule, type Slot } from "@/modules/recomp/meals";
import { weekCheckin, type Checkin } from "@/modules/recomp/checkin";
import { dayWithMode, stepsForWeek, swapDay, type DaySwap } from "@/modules/recomp/plan";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** A week's check-in as decided: applied (with the numbers before → after, for Undo) or dismissed. */
export type CheckinRecord = { week: number; date: string; applied?: { kcal?: [number, number]; steps?: [number, number] }; dismissed?: boolean };

export type BodyPlan = {
  owner_id: string;
  setup: Setup;
  person: Person;
  targets: Targets;
  overrides: Partial<Pick<Targets, "kcal" | "protein" | "steps">>;
  week: PlanDay[];
  day_modes: Record<string, DayMode>;
  /** Foods to leave out (dislikes and allergies), filled when the plan is loaded. */
  avoid?: string[];
  /** Sessions moved for a date: the weekday (Monday = 0) whose session that date does. */
  day_moves?: Record<string, number>;
  /** What you chose to do on a date instead of the plan. */
  day_swaps?: Record<string, DaySwap>;
  meal_picks?: Record<string, Partial<Record<Slot, string>>>;
  checkins?: CheckinRecord[];
  started_on: string;
  active: boolean;
  updated_at: string;
};

/** The person's numbers the plan starts from: latest weight, the Body goal, age/sex/height, last 4 weeks of steps. */
export async function planPerson(session: AppSession, ownerId: string): Promise<Person & { known: { weight: boolean; profile: boolean } }> {
  const db = session.supabase;
  const today = todayIn(session.profile.timezone);
  const none = Promise.resolve({ data: null });
  const [w, g, prof, steps] = await Promise.all([
    db.from("body_metrics").select("weight_kg").eq("owner_id", ownerId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("body_goals").select("target_weight_kg").eq("owner_id", ownerId).maybeSingle(),
    session.isModuleEnabled("medical_records") && session.accessTo("medical_records", ownerId) !== "none" ? db.from("medical_profiles").select("height_cm, sex, date_of_birth").eq("owner_id", ownerId).maybeSingle() : none,
    session.isModuleEnabled("wearables") && session.accessTo("wearables", ownerId) !== "none" ? db.from("wearable_daily").select("steps").eq("owner_id", ownerId).gte("day", addDays(today, -28)).not("steps", "is", null) : Promise.resolve({ data: [] }),
  ]);
  const p = prof.data as { height_cm: number | null; sex: Person["sex"]; date_of_birth: string | null } | null;
  const s = ((steps.data ?? []) as { steps: number }[]).map((x) => x.steps).filter((n) => n > 300);
  const age = p?.date_of_birth ? Math.floor((Date.parse(today) - Date.parse(p.date_of_birth)) / (365.25 * 864e5)) : null;
  return {
    sex: p?.sex ?? null,
    age,
    heightCm: p?.height_cm ?? null,
    weightKg: Number(w.data?.weight_kg ?? 0) || 0,
    targetKg: g.data?.target_weight_kg != null ? Number(g.data.target_weight_kg) : null,
    avgSteps: s.length >= 5 ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : null,
    known: { weight: Boolean(w.data?.weight_kg), profile: Boolean(p?.sex && p?.height_cm && p?.date_of_birth) },
  };
}

export async function loadPlan(session: AppSession, ownerId: string): Promise<BodyPlan | null> {
  if (!session.isModuleEnabled("body_recomp") || session.accessTo("body_recomp", ownerId) === "none") return null;
  const { data, error } = await session.supabase.from("body_plans").select("*").eq("owner_id", ownerId).eq("active", true).maybeSingle();
  if (error || !data) return null; // no plan, or not set up on this database yet
  // Dislikes and allergies keep foods out of the suggested meals.
  const [goals, allergies] = await Promise.all([
    session.supabase.from("nutrition_goals").select("dislikes").eq("owner_id", ownerId).maybeSingle(),
    session.supabase.from("medical_events").select("title").eq("owner_id", ownerId).eq("category", "allergy"),
  ]);
  const avoid = avoidTerms([(goals.data as { dislikes: string | null } | null)?.dislikes, ...((allergies.data ?? []) as { title: string }[]).map((a) => a.title)]);
  return { ...(data as BodyPlan), avoid };
}

/** The targets in force: the plan's, with the person's own tweaks on top. */
export const effectiveTargets = (p: BodyPlan): Targets => ({ ...p.targets, ...p.overrides });

/** Week of the plan (1 = the week it started). */
export const planWeekNo = (p: BodyPlan, today: string) => Math.max(1, Math.floor((Date.parse(today) - Date.parse(p.started_on)) / (7 * 864e5)) + 1);

/** Today's step target on the plan: the week's ramp, the person's own tweak, or the day's mode (unwell: none). */
export function planStepsToday(p: BodyPlan, today: string): number {
  const mode = p.day_modes?.[today] ?? null;
  const day = planDayOn(p, today, mode);
  return mode ? day.steps : p.overrides.steps ?? day.steps;
}

/** The plan's day on a date: that weekday's session (or the one moved there), after any "today is different". */
export function planDayOn(p: BodyPlan, date: string, mode: DayMode | null = p.day_modes?.[date] ?? null) {
  const planned = p.week[p.day_moves?.[date] ?? dowOf(date)];
  const day = dayWithMode(effectiveTargets(p), planned, mode, planWeekNo(p, date), { limits: p.setup.limits, hurts: p.setup.hurts });
  // Your own choice for the date wins over what the day's mode would do to the workout.
  const swap = p.day_swaps?.[date];
  return swap ? { ...day, workout: swapDay(planned, swap, p.setup) } : day;
}

/** Monday = 0. */
export const dowOf = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

/** What today looks like so far: eaten calories and protein, steps and burn from the band (null when not tracked). */
export async function planToday(session: AppSession, ownerId: string) {
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const db = session.supabase;
  const [food, band] = await Promise.all([
    session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) !== "none"
      ? db.from("food_entries").select("calories, protein_g, eaten_at, meal").eq("owner_id", ownerId).gte("eaten_at", startOfLocalDayIso(today)).limit(200)
      : Promise.resolve({ data: null }),
    session.isModuleEnabled("wearables") && session.accessTo("wearables", ownerId) !== "none" ? db.from("wearable_daily").select("steps, calories_burned").eq("owner_id", ownerId).eq("day", today).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const rows = ((food.data ?? null) as { calories: number | null; protein_g: number | null; eaten_at: string; meal: Slot }[] | null)?.filter((r) => localDate(r.eaten_at, tz) === today) ?? null;
  // What's been logged for each meal today (the plan's meals still to come share what's left).
  const bySlot: Partial<Record<Slot, { kcal: number; protein: number }>> = {};
  for (const r of rows ?? []) {
    const cur = bySlot[r.meal] ?? { kcal: 0, protein: 0 };
    bySlot[r.meal] = { kcal: cur.kcal + (r.calories ?? 0), protein: Math.round(cur.protein + Number(r.protein_g ?? 0)) };
  }
  const b = band.data as { steps: number | null; calories_burned: number | null } | null;
  // Protein and calories in supplements you ticked (whey) count, as in the Food diary.
  const supp = rows ? (await supplementNutrientsByDay(session, ownerId, today, today))[today] ?? {} : {};
  const [h, m] = localTime(new Date(), tz).split(":").map(Number);
  return {
    minute: h * 60 + m, today,
    kcal: rows ? rows.reduce((a, r) => a + (r.calories ?? 0), 0) + Math.round(supp.calories ?? 0) : null,
    protein: rows ? Math.round(rows.reduce((a, r) => a + Number(r.protein_g ?? 0), 0) + (supp.protein_g ?? 0)) : null,
    steps: b?.steps ?? null,
    burn: b?.calories_burned ?? null,
    bySlot: rows ? bySlot : null,
  };
}

/** The plan's meals on any date (its targets after that day's mode); null on an unwell day (eat to appetite). */
export function planMealsOn(plan: BodyPlan, date: string, bySlot: Partial<Record<Slot, { kcal: number; protein: number }>> | null = null) {
  const mode = plan.day_modes?.[date] ?? null;
  if (mode === "unwell") return null;
  const day = planDayOn(plan, date, mode);
  return planMeals(plan, date, { kcal: day.kcal, protein: day.protein, training: day.workout.kind === "strength", eatingOut: mode === "eating_out" || mode === "party" }, bySlot);
}

/** Today's meals for the plan: targets for the day (after any "today is different"), swaps chosen, what's logged. */
/**
 * The food rules on a date, from the plan: a no-non-veg or fasting weekday, and drinks (a usual drinks day or
 * "Drinks tonight"). A fasting day wins over a no-non-veg one.
 */
export function foodRulesOn(plan: BodyPlan, date: string): { rule: DayRule; drinks: number } {
  const dow = dowOf(date);
  const s = plan.setup;
  const rule: DayRule = s.fastDays?.includes(dow) ? "fast" : s.vegDays?.includes(dow) ? "veg" : null;
  const drinking = plan.day_modes?.[date] === "drinks" || Boolean(s.drinkDays?.includes(dow));
  return { rule, drinks: drinking ? Math.max(1, Math.min(6, s.drinks ?? 2)) : 0 };
}

export function planMeals(plan: BodyPlan, today: string, day: { kcal: number; protein: number; training: boolean; eatingOut: boolean }, bySlot: Partial<Record<Slot, { kcal: number; protein: number }>> | null) {
  const { rule, drinks } = foodRulesOn(plan, today);
  return dayMeals({
    kcal: day.kcal, protein: day.protein, diet: plan.setup.diet ?? "any", cuisines: plan.setup.cuisines ?? [], date: today,
    picks: plan.meal_picks?.[today], eaten: bySlot ?? {}, eatingOut: day.eatingOut, training: day.training, rule, drinks, avoid: plan.avoid,
  });
}

/**
 * This week's check-in for the plan: the last 14 days of weigh-ins, 7 days of food and steps, workouts done and
 * "different" days. Null in the first 4 days of a plan (too soon to say anything).
 */
export async function planCheckin(session: AppSession, plan: BodyPlan, today: string): Promise<Checkin | null> {
  if (Date.parse(today) - Date.parse(plan.started_on) < 4 * 864e5) return null;
  const db = session.supabase;
  const ownerId = plan.owner_id;
  const tz = session.profile.timezone;
  const from7 = addDays(today, -6);
  const can = (k: string) => session.isModuleEnabled(k) && session.accessTo(k, ownerId) !== "none";
  const none = Promise.resolve({ data: [] as unknown[] });
  const [w, f, st, wl, ss] = await Promise.all([
    db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", ownerId).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(addDays(today, -13))).order("measured_at"),
    can("food_diary") ? db.from("food_entries").select("eaten_at, calories, protein_g").eq("owner_id", ownerId).gte("eaten_at", startOfLocalDayIso(from7)).limit(1000) : none,
    can("wearables") ? db.from("wearable_daily").select("steps").eq("owner_id", ownerId).gte("day", from7) : none,
    can("fitness") ? db.from("workout_logs").select("performed_on, kind, status").eq("owner_id", ownerId).gte("performed_on", from7).eq("status", "done").neq("kind", "walk") : none,
    db.from("strength_sets").select("performed_on").eq("owner_id", ownerId).gte("performed_on", from7).limit(500),
  ]);
  // A gym day: a gym or class workout logged, or any strength sets that day (each day counted once).
  const gymDays = new Set([
    ...((wl.data ?? []) as { performed_on: string; kind: string }[]).filter((x) => x.kind === "gym" || x.kind === "class").map((x) => x.performed_on),
    ...((ss.data ?? []) as { performed_on: string }[]).map((x) => x.performed_on),
  ]);
  const byDay = new Map<string, { kcal: number; protein: number }>();
  const eatenRows = (f.data ?? []) as { eaten_at: string; calories: number | null; protein_g: number | null }[];
  const supps = can("food_diary") ? await supplementNutrientsByDay(session, ownerId, from7, today) : {};
  for (const r of [...eatenRows, ...supplementRows(supps, tz, eatenRows)]) {
    const d = localDate(r.eaten_at, tz);
    const cur = byDay.get(d) ?? { kcal: 0, protein: 0 };
    byDay.set(d, { kcal: cur.kcal + (r.calories ?? 0), protein: cur.protein + Number(r.protein_g ?? 0) });
  }
  // A day counts as logged with at least 800 kcal in it (a forgotten dinner shouldn't look like a deficit).
  const food = [...byDay.entries()].filter(([d, v]) => d < today && v.kcal >= 800).map(([date, v]) => ({ date, ...v }));
  const tg = effectiveTargets(plan);
  const week = planWeekNo(plan, today);
  return weekCheckin({
    goal: plan.setup.goal, paceKg: plan.targets.paceKg, startKg: plan.person.weightKg, weekNo: week,
    targets: { kcal: tg.kcal, protein: tg.protein, steps: plan.overrides.steps ?? stepsForWeek(tg, week), floor: tg.floor, maintenance: tg.maintenance },
    plannedSessions: plan.week.filter((d) => d.kind === "strength").length,
    weights: ((w.data ?? []) as { measured_at: string; weight_kg: number }[]).map((x) => ({ date: localDate(x.measured_at, tz), kg: Number(x.weight_kg) })),
    food,
    steps: ((st.data ?? []) as { steps: number | null }[]).map((x) => x.steps ?? 0),
    sessionsDone: gymDays.size,
    differentDays: Object.keys(plan.day_modes ?? {}).filter((d) => d >= from7 && d <= today).length,
    today,
  });
}
