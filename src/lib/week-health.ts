import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import { loadDays, waterSettings } from "@/lib/today";
import { proteinTarget } from "@/modules/body/recomp";
import type { WeekStats } from "@/modules/planner/next-week";
import type { WorkoutLog } from "@/lib/types";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** Your body and health numbers for one week (Mon–Sun), for the weekly review. Only what you track. */
export async function weekHealth(session: AppSession, start: string, today: string): Promise<WeekStats> {
  const me = session.userId;
  const tz = session.profile.timezone;
  const end = addDays(start, 6);
  const last = end > today ? today : end;
  const on = (k: string) => session.isModuleEnabled(k) && !session.isHiddenFor(k, me);
  const none = Promise.resolve({ data: null });
  const water = await waterSettings(session.supabase, me);
  const [days, logs, lifts, weights, food, ng] = await Promise.all([
    loadDays(session.supabase, me, { tz, today: last, days: 7, enabled: { medicines: on("medicines"), food: on("food_diary"), checkin: on("checkin"), supplements: on("supplements"), water: true }, waterTarget: water.target, supplementTimes: null }),
    on("fitness") ? session.supabase.from("workout_logs").select("performed_on, kind, status, duration_minutes").eq("owner_id", me).gte("performed_on", start).lte("performed_on", end) : none,
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", start).lte("performed_on", end) : none,
    on("body_recomp") ? session.supabase.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", me).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(start)).lt("measured_at", startOfLocalDayIso(addDays(end, 1))).order("measured_at") : none,
    on("food_diary") ? session.supabase.from("food_entries").select("eaten_at, protein_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(start)).lt("eaten_at", startOfLocalDayIso(addDays(end, 1))).limit(2000) : none,
    on("food_diary") ? session.supabase.from("nutrition_goals").select("protein_g").eq("owner_id", me).maybeSingle() : none,
  ]);
  const inWeek = days.statuses.filter((s) => s.date >= start && s.date <= end);
  const liftDays = lifts.data ? new Set((lifts.data as { performed_on: string }[]).map((r) => r.performed_on)) : null;
  const done = logs.data ? (logs.data as Pick<WorkoutLog, "status">[]).filter((l) => l.status === "done") : null;
  const w = (weights.data ?? null) as { weight_kg: number }[] | null;
  let proteinDays: number | null = null;
  if (food.data) {
    const goal = (ng.data as { protein_g: number | null } | null)?.protein_g ?? (w?.length ? proteinTarget(Number(w.at(-1)!.weight_kg)) : null);
    const per = new Map<string, number>();
    const rows = food.data as { eaten_at: string; protein_g: number | null }[];
    for (const e of [...rows, ...supplementRows(await supplementNutrientsByDay(session, me, start, end), tz, rows)]) per.set(localDate(e.eaten_at, tz), (per.get(localDate(e.eaten_at, tz)) ?? 0) + Number(e.protein_g ?? 0));
    proteinDays = goal ? [...per.values()].filter((p) => p >= goal).length : null;
  }
  return {
    liftDays: liftDays ? liftDays.size : null,
    workouts: done ? done.length : null,
    proteinDays,
    waterDays: inWeek.filter((s) => s.rings.find((r) => r.key === "water")?.pct === 1).length,
    closedDays: inWeek.some((s) => s.rings.length) ? inWeek.filter((s) => s.closed).length : null,
    weightChange: w && w.length >= 2 ? Math.round((Number(w.at(-1)!.weight_kg) - Number(w[0].weight_kg)) * 10) / 10 : null,
  };
}
