import "server-only";

import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import type { Chore, ChoreLog, FitnessClass, FocusSession, Goal, GoalMilestone, Jar, LibraryItem, Occasion, Task } from "@/lib/types";
import { weekTally } from "@/modules/chores/logic";
import { minutesOn } from "@/modules/goals/plan";
import { proteinTarget, readiness, readinessReasons, reasonShort, weeklyRate } from "@/modules/body/recomp";
import type { LiftRow } from "@/modules/body/records";
import { planStepsToday, type BodyPlan, planDayOn } from "@/lib/recomp";

import { buildBody, buildChores, buildCooking, buildFitness, buildFood, buildGoals, buildJars, buildPlan, buildReading, buildUpcoming, type ExtraSection, type Extras } from "@/modules/widget/extras";
import type { WidgetCtx } from "./auth";
import { supplementNutrients, supplementRows } from "@/lib/supplement-nutrients";

/**
 * The optional blocks, only for the sections asked for and only for modules the
 * household has on. All queries run together and are scoped to this person or
 * household by hand (the service-role client skips row-level security).
 */
export async function loadExtras(ctx: WidgetCtx, want: Set<ExtraSection>, today: string): Promise<Extras> {
  const { db, userId, householdId, tz } = ctx;
  // Queried alongside the module list, so a switched-off module costs one tiny empty query; pruneExtras drops it afterwards.
  const on = (section: ExtraSection) => want.has(section);
  const none = Promise.resolve({ data: null as unknown });

  const [food, goals, weight, bodyGoal, steps, plan, pantry, classes, logs, maint, docs, subs, occ] = await Promise.all([
    on("food") ? db.from("food_entries").select("eaten_at, calories, protein_g, carbs_g, fat_g").eq("owner_id", userId).gte("eaten_at", startOfLocalDayIso(today)) : none,
    on("food") ? db.from("nutrition_goals").select("calories, protein_g").eq("owner_id", userId).maybeSingle() : none,
    on("weight") ? db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", userId).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(addDays(today, -30))).order("measured_at", { ascending: false }).limit(60) : none,
    on("weight") ? db.from("body_goals").select("target_weight_kg").eq("owner_id", userId).maybeSingle() : none,
    // 70 days: readiness compares last night with the weeks before.
    on("steps") ? db.from("wearable_daily").select("day, steps, sleep_minutes, deep_sleep_minutes, resting_hr, hrv_ms").eq("owner_id", userId).gte("day", addDays(today, -70)).order("day", { ascending: false }) : none,
    on("cooking") ? db.from("meal_plan").select("meal, recipe_id, title").eq("household_id", householdId).eq("plan_date", today) : none,
    on("cooking") ? db.from("pantry_items").select("name, expires_on").eq("household_id", householdId).is("used_up_at", null).lte("expires_on", addDays(today, 3)).order("expires_on").limit(8) : none,
    on("fitness") ? db.from("fitness_classes").select("*").eq("owner_id", userId).eq("active", true) : none,
    on("fitness") ? db.from("workout_logs").select("class_id, status").eq("owner_id", userId).eq("performed_on", today) : none,
    on("upcoming") ? db.from("maintenance_tasks").select("title, next_due_on").eq("household_id", householdId).lte("next_due_on", addDays(today, 30)) : none,
    on("upcoming") ? db.from("documents").select("title, expires_on").eq("household_id", householdId).lte("expires_on", addDays(today, 60)) : none,
    on("upcoming") ? db.from("subscriptions").select("name, next_renewal_on").eq("household_id", householdId).eq("active", true).lte("next_renewal_on", addDays(today, 7)) : none,
    on("upcoming") ? db.from("occasions").select("*").eq("household_id", householdId) : none,
  ]);

  const out: Extras = {};
  if (on("body")) out.body = await loadBody(ctx, today);
  if (on("goals") || on("plan") || on("chores") || on("jars") || on("reading")) await loadPlanner(ctx, want, today, out);
  if (on("food")) {
    const logged = ((food.data ?? []) as { eaten_at: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }[]).filter((e) => localDate(e.eaten_at, tz) === today);
    const todays = [...logged, ...supplementRows(await supplementNutrients(db, userId, today, today), tz, logged, today)];
    out.food = buildFood(todays, goals.data as { calories: number | null; protein_g: number | null } | null);
  }
  // The body plan (steps target and today's session) and your own step target, for the Body widget.
  const [bodyPlan, ownTarget] = on("weight") || on("steps")
    ? await Promise.all([
        db.from("body_plans").select("*").eq("owner_id", userId).eq("active", true).maybeSingle().then((r) => (r.error ? null : (r.data as BodyPlan | null))),
        db.from("profiles").select("steps_target").eq("id", userId).maybeSingle().then((r) => ((r.data as { steps_target?: number | null } | null)?.steps_target ?? null)),
      ])
    : [null, null];
  if (on("weight")) {
    const ws = ((weight.data ?? []) as { measured_at: string; weight_kg: number }[]).map((w) => ({ day: localDate(w.measured_at, tz), kg: Number(w.weight_kg) }));
    const kg = ws[0]?.kg ?? null;
    const weekAgo = ws[0] ? ws.find((w) => w.day <= addDays(ws[0].day, -6)) : undefined;
    const target = (bodyGoal.data as { target_weight_kg: number | null } | null)?.target_weight_kg;
    const w = bodyPlan ? planDayOn(bodyPlan, today).workout : null;
    out.weight = {
      kg, target: target == null ? null : Number(target),
      change7: kg !== null && weekAgo ? Math.round((kg - weekAgo.kg) * 10) / 10 : null,
      session: w ? (w.kind === "rest" ? "Rest day" : `${w.title} · ${w.minutes} min`) : null,
    };
  }
  if (on("steps")) {
    const desc = (steps.data ?? []) as { day: string; steps: number | null; sleep_minutes: number | null; deep_sleep_minutes: number | null; resting_hr: number | null; hrv_ms: number | null }[];
    const row = desc.find((r) => r.day >= addDays(today, -2));
    const fresh = desc[0] && desc[0].day >= addDays(today, -1);
    const r = fresh ? readiness([...desc].reverse(), today) : null;
    const top = r ? readinessReasons(r)[0] : undefined;
    out.steps = {
      day: row?.day ?? "", steps: row?.steps ?? null, sleepMin: row?.sleep_minutes ?? null, restingHr: row?.resting_hr ?? null,
      deepMin: row?.deep_sleep_minutes ?? null,
      target: bodyPlan ? planStepsToday(bodyPlan, today) : ownTarget,
      readiness: r?.score ?? null,
      reason: top && top.effect === "bad" ? reasonShort(top) : null,
    };
  }
  if (on("cooking")) {
    const planRows = (plan.data ?? []) as { meal: string; recipe_id: string | null; title: string | null }[];
    const ids = [...new Set(planRows.map((p) => p.recipe_id).filter(Boolean))] as string[];
    const titles = new Map<string, string>();
    if (ids.length) {
      const { data } = await db.from("recipes").select("id, title").eq("household_id", householdId).in("id", ids);
      for (const r of (data ?? []) as { id: string; title: string }[]) titles.set(r.id, r.title);
    }
    out.cooking = buildCooking(planRows, titles, (pantry.data ?? []) as { name: string; expires_on: string | null }[], today);
  }
  if (on("fitness")) out.fitness = buildFitness((classes.data ?? []) as FitnessClass[], (logs.data ?? []) as { class_id: string | null; status: "done" | "skipped" }[], today);
  if (on("upcoming")) {
    out.upcoming = buildUpcoming(
      {
        maintenance: (maint.data ?? []) as { title: string; next_due_on: string | null }[],
        documents: (docs.data ?? []) as { title: string; expires_on: string | null }[],
        subscriptions: (subs.data ?? []) as { name: string; next_renewal_on: string | null }[],
        occasions: (occ.data ?? []) as Occasion[],
      },
      today,
    );
  }
  return out;
}

/** Goals, plan, chores, jars and books. Each query is scoped by hand: your own, or the household's shared ones. */
async function loadPlanner(ctx: WidgetCtx, want: Set<ExtraSection>, today: string, out: Extras) {
  const { db, userId, householdId, tz } = ctx;
  const none = Promise.resolve({ data: null as unknown });
  const [goals, tasks, focus, chores, log, members, jars, books] = await Promise.all([
    want.has("goals") || want.has("plan")
      ? db.from("goals").select("*").eq("household_id", householdId).or(`scope.eq.household,owner_id.eq.${userId}`).order("created_at")
      : none,
    want.has("plan") ? db.from("tasks").select("*").eq("owner_id", userId).eq("planned_date", today) : none,
    want.has("plan") ? db.from("focus_sessions").select("*").eq("owner_id", userId).gte("started_at", startOfLocalDayIso(addDays(today, -1))) : none,
    want.has("chores") ? db.from("chores").select("*").eq("household_id", householdId).is("archived_at", null) : none,
    want.has("chores") ? db.from("chore_log").select("done_by, done_on, points").eq("household_id", householdId).gte("done_on", addDays(today, -7)) : none,
    want.has("chores") ? db.from("household_members").select("user_id").eq("household_id", householdId) : none,
    want.has("jars")
      ? db.from("jars").select("*").eq("household_id", householdId).is("archived_at", null).or(`scope.eq.household,owner_id.eq.${userId}`)
      : none,
    want.has("reading") ? db.from("library_items").select("*").eq("owner_id", userId).eq("status", "reading").order("created_at", { ascending: false }).limit(4) : none,
  ]);

  const goalRows = (goals.data ?? []) as Goal[];
  if (want.has("goals") && goalRows.length) {
    const { data } = await db.from("goal_milestones").select("*").in("goal_id", goalRows.map((g) => g.id)).order("position");
    out.goals = buildGoals(goalRows, (data ?? []) as GoalMilestone[], today);
  } else if (want.has("goals")) {
    out.goals = buildGoals([], [], today);
  }
  if (want.has("plan")) {
    const titles = new Map(goalRows.map((g) => [g.id, g.title]));
    out.plan = buildPlan((tasks.data ?? []) as Task[], titles, minutesOn((focus.data ?? []) as FocusSession[], today, tz));
  }
  if (want.has("chores")) {
    const ids = ((members.data ?? []) as { user_id: string }[]).map((m) => m.user_id);
    out.chores = buildChores((chores.data ?? []) as Chore[], weekTally((log.data ?? []) as ChoreLog[], ids, today), userId, today);
  }
  if (want.has("jars")) {
    const jarRows = (jars.data ?? []) as Jar[];
    let entries: { jar_id: string; amount: number }[] = [];
    if (jarRows.length) {
      const { data } = await db.from("jar_entries").select("jar_id, amount").in("jar_id", jarRows.map((j) => j.id));
      entries = (data ?? []) as typeof entries;
    }
    out.jars = buildJars(jarRows, entries);
  }
  if (want.has("reading")) out.reading = buildReading((books.data ?? []) as LibraryItem[]);
}

/** Readiness, today's protein against target, the 4-week weight trend and lifting days this week. All your own rows. */
async function loadBody(ctx: WidgetCtx, today: string) {
  const { db, userId, tz } = ctx;
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const [{ data: wear }, { data: food }, { data: ng }, { data: weights }, { data: lifts }, { data: goal }] = await Promise.all([
    db.from("wearable_daily").select("day, hrv_ms, resting_hr, sleep_minutes").eq("owner_id", userId).gte("day", addDays(today, -70)).order("day"),
    db.from("food_entries").select("eaten_at, protein_g").eq("owner_id", userId).gte("eaten_at", startOfLocalDayIso(today)),
    db.from("nutrition_goals").select("protein_g").eq("owner_id", userId).maybeSingle(),
    // 63 days: 4 weeks for the trend, and 8 weeks plus one for the week results.
    db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", userId).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(addDays(today, -63))).order("measured_at"),
    // A year of lifts, so a record this week is measured against everything before it.
    db.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", userId).not("weight_kg", "is", null).gte("performed_on", addDays(today, -365)).limit(20000),
    db.from("body_goals").select("start_weight_kg, target_weight_kg, milestones, target_date").eq("owner_id", userId).maybeSingle(),
  ]);
  const w = (wear ?? []) as { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[];
  const fresh = w.at(-1) && w.at(-1)!.day >= addDays(today, -1);
  const all = [...new Map(((weights ?? []) as { measured_at: string; weight_kg: number }[]).map((r) => [localDate(r.measured_at, tz), Number(r.weight_kg)])).entries()].map(([date, value]) => ({ date, value }));
  const pts = all.filter((p) => p.date >= addDays(today, -28));
  const latest = pts.at(-1)?.value ?? null;
  const liftRows = (lifts ?? []) as LiftRow[];
  const protein = ((food ?? []) as { eaten_at: string; protein_g: number | null }[]).filter((e) => localDate(e.eaten_at, tz) === today).reduce((a, e) => a + Number(e.protein_g ?? 0), 0)
    + ((await supplementNutrients(db, userId, today, today))[today]?.protein_g ?? 0);
  return buildBody({
    readiness: fresh ? (readiness(w, today)?.score ?? null) : null,
    protein,
    proteinGoal: (ng as { protein_g: number | null } | null)?.protein_g ?? (latest !== null ? proteinTarget(latest) : null),
    kgPerWeek: weeklyRate(pts),
    liftDays: new Set(liftRows.filter((r) => r.performed_on >= monday).map((r) => r.performed_on)).size,
    goal: (() => {
      const g = goal as { start_weight_kg: number | null; target_weight_kg: number | null; milestones: number[] | null; target_date: string | null } | null;
      return g?.start_weight_kg != null && g.target_weight_kg != null && latest !== null ? { start: Number(g.start_weight_kg), target: Number(g.target_weight_kg), latest, milestones: (g.milestones ?? []).map(Number), targetDate: g.target_date } : null;
    })(),
    today, latest, weights: all, lifts: liftRows,
  });
}
