import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, dayOfWeek, localDate, startOfLocalDayIso, todayIn } from "@/lib/dates";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";
import { effectiveTargets, planDayOn, planStepsToday, type BodyPlan } from "@/lib/recomp";
import { proteinTarget } from "@/modules/body/recomp";
import { pickLine, remember, type Facts, type Picked, type Seen } from "@/modules/motivation/pick";
import { VOICES, type Voice } from "@/modules/motivation/lines";
import { comebacks, nextMilestone, promiseDays, quietDays, thenAndNow, treatProgress, waistWhileSteady, type PromiseKind } from "@/modules/motivation/progress";

export type MotivationPrefs = { voice: Voice; why: string | null; why_on: string | null; treat_name: string | null; treat_goal: number | null; treat_per: number | null; treat_since: string | null; seen: Seen[] };
export type PromiseRow = { owner_id: string; week_start: string; kind: PromiseKind; title: string; target: number; ticks: string[] };

export const mondayOf = (d: string) => addDays(d, -((dayOfWeek(d) + 6) % 7));

/** Everything the motivation pieces are built from: your own rows only. */
export async function motivationData(session: AppSession) {
  const db = session.supabase;
  const me = session.userId;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const monday = mondayOf(today);
  const since = addDays(today, -90);
  const eight = addDays(today, -56);
  const on = (m: string) => session.isModuleEnabled(m) && !session.isHiddenFor(m, me);
  const none = Promise.resolve({ data: null as unknown });
  const [prefsRes, promiseRes, planRes, food, sets, logs, wear, metrics, goals, supps] = await Promise.all([
    db.from("motivation").select("voice, why, why_on, treat_name, treat_goal, treat_per, treat_since, seen").eq("owner_id", me).maybeSingle(),
    db.from("weekly_promises").select("*").eq("owner_id", me).eq("week_start", monday).maybeSingle(),
    on("body_recomp") ? db.from("body_plans").select("*").eq("owner_id", me).eq("active", true).maybeSingle() : none,
    on("food_diary") ? db.from("food_entries").select("eaten_at, protein_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(since)).order("eaten_at", { ascending: false }).limit(5000) : none,
    on("fitness") ? db.from("strength_sets").select("performed_on, exercise, weight_kg, reps").eq("owner_id", me).gte("performed_on", since).order("performed_on", { ascending: false }).limit(3000) : none,
    on("fitness") ? db.from("workout_logs").select("performed_on, kind").eq("owner_id", me).eq("status", "done").order("performed_on", { ascending: false }).limit(1200) : none,
    on("wearables") ? db.from("wearable_daily").select("day, steps, sleep_minutes").eq("owner_id", me).gte("day", eight) : none,
    on("body_recomp") ? db.from("body_metrics").select("measured_at, weight_kg, waist_cm").eq("owner_id", me).gte("measured_at", startOfLocalDayIso(since)).order("measured_at") : none,
    on("food_diary") ? db.from("nutrition_goals").select("protein_g").eq("owner_id", me).maybeSingle() : none,
    on("food_diary") ? supplementNutrientsByDay(session, me, since, today) : Promise.resolve({}),
  ]);
  const plan = (planRes.data ?? null) as BodyPlan | null;
  const activePlan = plan && today >= plan.started_on ? plan : null;
  const meals = (food.data ?? []) as { eaten_at: string; protein_g: number | null }[];
  const liftRows = (sets.data ?? []) as { performed_on: string; exercise: string; weight_kg: number | null; reps: number | null }[];
  const logRows = (logs.data ?? []) as { performed_on: string; kind: string }[];
  const wearRows = (wear.data ?? []) as { day: string; steps: number | null; sleep_minutes: number | null }[];
  const body = (metrics.data ?? []) as { measured_at: string; weight_kg: number | null; waist_cm: number | null }[];
  const points = (k: "weight_kg" | "waist_cm") => [...new Map(body.filter((r) => r[k] != null).map((r) => [localDate(r.measured_at, tz), Number(r[k])])).entries()].map(([date, value]) => ({ date, value }));
  const weights = points("weight_kg");
  const waist = points("waist_cm");

  const liftDays = liftRows.map((r) => r.performed_on);
  const gymDays = new Set([...liftDays, ...logRows.filter((l) => l.kind === "gym" || l.kind === "class").map((l) => l.performed_on)]);
  const workoutDays = new Set([...liftDays, ...logRows.map((l) => l.performed_on)]);
  const walkDays = logRows.filter((l) => l.kind === "walk").map((l) => l.performed_on);
  const active = [...meals.map((m) => localDate(m.eaten_at, tz)), ...workoutDays].filter((d) => d >= since);

  const day = activePlan ? planDayOn(activePlan, today) : null;
  const w = day?.workout ?? null;
  const proteinGoal = activePlan ? effectiveTargets(activePlan).protein : ((goals.data as { protein_g: number | null } | null)?.protein_g ?? (weights.length ? proteinTarget(weights.at(-1)!.value) : null));
  const protein = new Map<string, number>();
  for (const r of [...meals, ...supplementRows(supps, tz, meals)]) {
    const d = localDate(r.eaten_at, tz);
    protein.set(d, (protein.get(d) ?? 0) + Number(r.protein_g ?? 0));
  }
  const proteinMet = proteinGoal ? [...protein].filter(([, g]) => g >= proteinGoal).map(([d]) => d) : [];

  // The last time you did one of today's exercises with a weight: its heaviest set that day.
  const names = new Set((w?.exercises ?? []).map((e) => e.name.toLowerCase()));
  const before = liftRows.filter((r) => r.performed_on < today && r.weight_kg && r.reps && names.has(r.exercise.toLowerCase()));
  const lastDay = before[0]?.performed_on;
  const best = before.filter((r) => r.performed_on === lastDay).sort((a, b) => Number(b.weight_kg) - Number(a.weight_kg))[0];

  const firstWeight = weights.find((p) => !activePlan || p.date >= activePlan.started_on);
  const lost = firstWeight && weights.length ? Math.round((firstWeight.value - weights.at(-1)!.value) * 10) / 10 : 0;
  const prefs: MotivationPrefs = { voice: "straight", why: null, why_on: null, treat_name: null, treat_goal: null, treat_per: null, treat_since: null, seen: [], ...((prefsRes.data ?? {}) as Partial<MotivationPrefs>) };
  if (!VOICES.includes(prefs.voice)) prefs.voice = "straight";
  const promise = (promiseRes.data ?? null) as PromiseRow | null;
  const weekTarget = activePlan ? activePlan.week.filter((d) => d.kind === "strength").length : 0;

  const facts: Facts = {
    quiet: quietDays(active, today),
    doneToday: workoutDays.has(today) && (w?.kind !== "walk" || walkDays.includes(today)),
    kind: w ? (w.kind === "activity" ? "other" : w.kind) : null,
    title: w?.title ?? "",
    week: { done: [...gymDays].filter((d) => d >= monday && d <= today).length, target: weekTarget },
    lift: best ? { ex: best.exercise, kg: Number(best.weight_kg), reps: best.reps! } : null,
    sleepMin: wearRows.find((r) => r.day === today)?.sleep_minutes ?? null,
    proteinDays: proteinMet.filter((d) => d >= monday && d <= today).length,
    weight: lost >= 0.5 && firstWeight ? { kg: lost, since: firstWeight.date } : null,
    waistCm: waistWhileSteady(waist, weights, today),
    milestone: logs.data ? nextMilestone(workoutDays.size) : null,
    steps: wearRows.find((r) => r.day === today)?.steps ?? null,
  };

  return {
    today,
    monday,
    prefs,
    facts,
    // A planned session yesterday that didn't happen: the moment to show why you started.
    missedYesterday: Boolean(activePlan && addDays(today, -1) >= activePlan.started_on && planDayOn(activePlan, addDays(today, -1)).workout.kind === "strength" && !gymDays.has(addDays(today, -1))),
    canSkip: Boolean(activePlan),
    stepsTarget: activePlan && day?.steps ? planStepsToday(activePlan, today) : null,
    comebacks: comebacks(active),
    promise: promise ? { ...promise, kept: promiseDays(monday, promise.ticks, promise.kind === "gym" ? gymDays : promise.kind === "walk" ? walkDays : promise.kind === "protein" ? proteinMet : []) } : null,
    treat: prefs.treat_name && prefs.treat_goal && prefs.treat_per && prefs.treat_since ? { name: prefs.treat_name, ...treatProgress({ goal: prefs.treat_goal, per: prefs.treat_per, since: prefs.treat_since }, workoutDays) } : null,
    proof: thenAndNow({
      today,
      lifts: liftRows.filter((r) => r.performed_on >= eight && r.weight_kg).map((r) => ({ exercise: r.exercise, date: r.performed_on, kg: Number(r.weight_kg) })),
      steps: wearRows.filter((r) => r.steps != null && r.day < today).map((r) => ({ date: r.day, value: r.steps! })),
      protein: [...protein].filter(([d]) => d >= eight && d < today).map(([date, value]) => ({ date, value })),
      waist: waist.filter((p) => p.date >= eight),
      weight: weights.filter((p) => p.date >= eight),
    }),
  };
}

export type MotivationData = Awaited<ReturnType<typeof motivationData>>;

/** Today's line for the banner, kept the same all day and remembered so it isn't repeated. */
export async function todaysLine(session: AppSession, data: MotivationData, o: { title?: string; sinceLabel: (d: string) => string }): Promise<Picked> {
  const { prefs, facts, today } = data;
  const picked = pickLine(facts, { voice: prefs.voice, lang: session.profile.language ?? "en", today, seen: prefs.seen, ...o });
  if (!prefs.seen.some((x) => x.on === today && x.id === picked.id)) {
    // If this can't be saved (e.g. the database update isn't run yet) the line still shows.
    await session.supabase.from("motivation").upsert({ owner_id: session.userId, seen: remember(prefs.seen, picked, today, addDays(today, -30)) });
  }
  return picked;
}
