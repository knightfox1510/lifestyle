import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, dayOfWeek, localDate, zonedIso } from "@/lib/dates";
import { waterSettings } from "@/lib/today";
import { effectiveTargets, type BodyPlan } from "@/lib/recomp";
import { thisWeekRows, type WeekRow } from "@/modules/planner/this-week";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** This week's counts for your own Today, from your lifts, gym workouts, food and water logs. */
export async function loadThisWeek(session: AppSession, today: string, plan: BodyPlan | null): Promise<WeekRow[]> {
  const me = session.userId;
  const tz = session.profile.timezone;
  const db = session.supabase;
  const on = (m: string) => session.isModuleEnabled(m) && session.isShown(m);
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d <= today);
  const from = zonedIso(monday, "00:00", tz);
  const none = Promise.resolve({ data: [] as unknown[] });
  const [lifts, logs, food, fluid, goals, gymGoal, water] = await Promise.all([
    on("fitness") ? db.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", monday).limit(1000) : none,
    on("fitness") ? db.from("workout_logs").select("performed_on").eq("owner_id", me).eq("kind", "gym").eq("status", "done").gte("performed_on", monday) : none,
    on("food_diary") ? db.from("food_entries").select("eaten_at, protein_g").eq("owner_id", me).gte("eaten_at", from).limit(3000) : none,
    db.from("fluid_intake").select("occurred_at, volume_ml").eq("owner_id", me).neq("drink", "alcohol").gte("occurred_at", from).limit(3000),
    on("food_diary") ? db.from("nutrition_goals").select("protein_g").eq("owner_id", me).maybeSingle() : Promise.resolve({ data: null }),
    on("fitness") ? db.from("fitness_goals").select("times_per_week").eq("owner_id", me).eq("kind", "gym").eq("active", true).maybeSingle() : Promise.resolve({ data: null }),
    waterSettings(db, me),
  ]);
  const byDay = <T extends Record<string, unknown>>(rows: T[], at: keyof T, value: keyof T) =>
    rows.reduce<Record<string, number>>((a, r) => { const d = localDate(r[at] as string, tz); a[d] = (a[d] ?? 0) + Number(r[value] ?? 0); return a; }, {});
  const meals = (food.data ?? []) as { eaten_at: string; protein_g: number | null }[];
  const supps = on("food_diary") ? await supplementNutrientsByDay(session, me, monday, today) : {};
  const strengthTarget = plan ? plan.week.filter((d) => d.kind === "strength").length : (gymGoal.data as { times_per_week: number } | null)?.times_per_week ?? 0;
  const protein = plan ? effectiveTargets(plan).protein : (goals.data as { protein_g: number | null } | null)?.protein_g ?? null;
  return thisWeekRows({
    days,
    strength: on("fitness") && strengthTarget ? { target: strengthTarget, dates: [...((lifts.data ?? []) as { performed_on: string }[]), ...((logs.data ?? []) as { performed_on: string }[])].map((x) => x.performed_on) } : null,
    protein: on("food_diary") && protein ? { goal: protein, byDay: byDay([...meals, ...supplementRows(supps, tz, meals)], "eaten_at", "protein_g") } : null,
    water: { goal: water.target, byDay: byDay((fluid.data ?? []) as { occurred_at: string; volume_ml: number }[], "occurred_at", "volume_ml") },
  });
}
