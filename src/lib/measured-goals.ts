import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, lastNDays, localDate } from "@/lib/dates";
import { goalPace, weeklyRate } from "@/modules/body/recomp";
import { goalProgress, withLiftDays, type FitnessGoal } from "@/modules/fitness/goals";
import { totals } from "@/modules/food/meta";
import type { BodyGoals, FoodEntry, WorkoutLog } from "@/lib/types";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** A target the app measures for you, shown in Plan next to your own goals. */
export type MeasuredGoal = {
  key: "weight" | "workouts" | "protein";
  title: string;
  /** How it's going, from your own data. */
  detail: string;
  pct: number;
  status: "good" | "behind" | "early";
  /** Where you log it, and where you change the target. */
  href: string;
  edit: string;
};

type T = (k: string, v?: Record<string, string | number>) => string;

/**
 * Your measured targets (weight goal, workouts a week, protein) with progress from what you log, for Plan.
 * Only for features you use; nothing for a target you haven't set. `missingWeight` says Body is on but there's
 * no weight goal yet, so Plan can offer one instead of a hand-ticked "Lose 6 kg".
 */
export async function measuredGoals(session: AppSession, today: string, t: T): Promise<{ items: MeasuredGoal[]; missingWeight: boolean; currentWeight: number | null }> {
  const me = session.userId;
  const tz = session.profile.timezone;
  const db = session.supabase;
  const on = (k: string) => session.isModuleEnabled(k) && !session.isHiddenFor(k, me);
  const none = Promise.resolve({ data: null });
  const [bg, bm, fg, logs, lifts, ng, food] = await Promise.all([
    on("body_recomp") ? db.from("body_goals").select("*").eq("owner_id", me).maybeSingle() : none,
    on("body_recomp") ? db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", me).not("weight_kg", "is", null).gte("measured_at", `${addDays(today, -60)}T00:00:00Z`).order("measured_at") : none,
    on("fitness") ? db.from("fitness_goals").select("*").eq("owner_id", me).eq("active", true) : none,
    on("fitness") ? db.from("workout_logs").select("*").eq("owner_id", me).gte("performed_on", addDays(today, -7)) : none,
    on("fitness") ? db.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", addDays(today, -7)) : none,
    on("food_diary") ? db.from("nutrition_goals").select("protein_g").eq("owner_id", me).maybeSingle() : none,
    on("food_diary") ? db.from("food_entries").select("eaten_at, calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", me).gte("eaten_at", `${addDays(today, -7)}T00:00:00Z`) : none,
  ]);
  const items: MeasuredGoal[] = [];

  // Weight: progress from start to target, and the pace from the last four weeks.
  const goal = bg.data as BodyGoals | null;
  const weights = ((bm.data ?? []) as { measured_at: string; weight_kg: number }[]).map((x) => ({ date: localDate(x.measured_at, tz), value: Number(x.weight_kg) }));
  const latest = weights.at(-1)?.value ?? null;
  if (goal?.target_weight_kg != null) {
    const target = Number(goal.target_weight_kg);
    const start = goal.start_weight_kg != null ? Number(goal.start_weight_kg) : weights[0]?.value ?? null;
    const pct = latest !== null && start !== null && start !== target ? Math.round(Math.max(0, Math.min(100, ((start - latest) / (start - target)) * 100))) : 0;
    const rate = weeklyRate(weights.filter((w) => w.date >= addDays(today, -28)));
    const pace = latest !== null ? goalPace({ latest, target, targetDate: goal.target_date, today, rate, bodyFat: null, targetBodyFat: null }) : null;
    const status = !pace || pace.status === "no_trend" || pace.status === "no_date" ? "early" : pace.status === "behind" || pace.status === "wrong_way" ? "behind" : "good";
    items.push({
      key: "weight",
      title: t("Reach {kg} kg", { kg: target }),
      detail: latest === null
        ? t("Weigh in to start tracking")
        : `${t("Now {kg} kg", { kg: latest })} · ${pace?.status === "reached" ? t("reached") : t("{kg} kg to go", { kg: Math.abs(Math.round((latest - target) * 10) / 10) })}${pace?.status === "ahead" ? ` · ${t("ahead of plan")}` : pace?.status === "behind" ? ` · ${t("behind plan")}` : ""}`,
      pct,
      status,
      href: "/body",
      edit: "/targets#weight",
    });
  }

  // Workouts this week against your weekly targets.
  const fgs = (fg.data ?? []) as FitnessGoal[];
  if (fgs.length) {
    const ls = withLiftDays((logs.data ?? []) as WorkoutLog[], ((lifts.data ?? []) as { performed_on: string }[]).map((r) => r.performed_on));
    const pr = fgs.map((g) => goalProgress(g, ls, today));
    const done = pr.reduce((a, p) => a + Math.min(p.done, p.target), 0);
    const want = pr.reduce((a, p) => a + p.target, 0);
    items.push({
      key: "workouts",
      title: t("Work out {n} times a week", { n: want }),
      detail: t("{done} of {n} this week", { done, n: want }),
      pct: want ? Math.round((done / want) * 100) : 0,
      status: pr.some((p) => p.state === "behind") ? "behind" : "good",
      href: "/fitness",
      edit: "/targets#workouts",
    });
  }

  // Protein: days in the last week you hit it.
  const protein = (ng.data as { protein_g: number | null } | null)?.protein_g ?? null;
  if (protein) {
    const meals = (food.data ?? []) as FoodEntry[];
    const supps = on("food_diary") ? await supplementNutrientsByDay(session, me, addDays(today, -7), today) : {};
    const entries = [...meals, ...supplementRows(supps, tz, meals) as FoodEntry[]];
    const days = lastNDays(today, 7);
    const hit = days.filter((d) => totals(entries.filter((e) => localDate(e.eaten_at, tz) === d)).protein_g >= protein).length;
    const logged = days.filter((d) => entries.some((e) => localDate(e.eaten_at, tz) === d)).length;
    items.push({
      key: "protein",
      title: t("{g} g protein a day", { g: protein }),
      detail: logged ? t("Hit on {n} of the last 7 days", { n: hit }) : t("Log meals to start tracking"),
      pct: Math.round((hit / 7) * 100),
      status: !logged ? "early" : hit >= 4 ? "good" : "behind",
      href: "/food",
      edit: "/targets#food",
    });
  }

  return { items, missingWeight: on("body_recomp") && goal?.target_weight_kg == null, currentWeight: latest };
}

/** What the "this is measurable" hint needs: your weight, any weight goal, and which features are on. */
export async function measuredContext(session: AppSession, currentWeight: number | null): Promise<import("@/components/goals/measured-hint").MeasuredContext> {
  const me = session.userId;
  const on = (k: string) => session.isModuleEnabled(k) && !session.isHiddenFor(k, me);
  const { data } = on("body_recomp") ? await session.supabase.from("body_goals").select("*").eq("owner_id", me).maybeSingle() : { data: null };
  const g = data as BodyGoals | null;
  return {
    ownerId: me,
    currentWeight,
    weightGoal: g?.target_weight_kg != null ? { target: Number(g.target_weight_kg), date: g.target_date, bodyFat: g.target_body_fat_pct != null ? Number(g.target_body_fat_pct) : null } : null,
    on: { body: on("body_recomp"), fitness: on("fitness"), food: on("food_diary") },
  };
}
