import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppSession } from "@/lib/session";
import type { Nutrients } from "@/modules/nutrition/nutrients";
import { localDate, zonedIso } from "@/lib/dates";
import { supplementTotals } from "@/modules/nutrition/supplements";
import { medicineDoseNutrients } from "@/modules/medicines/nutrients";

/**
 * Nutrients from supplements ticked as taken and medicine doses marked taken
 * (e.g. calcium + D3, iron, B12 tablets), per day (YYYY-MM-DD), for one
 * person. Respects each module's share; returns {} when there's nothing.
 */
export function supplementNutrientsByDay(session: AppSession, ownerId: string, from: string, to: string): Promise<Record<string, Nutrients>> {
  const can = (m: string) => session.isModuleEnabled(m) && session.accessTo(m, ownerId) !== "none";
  return supplementNutrients(session.supabase, ownerId, from, to, { supplements: can("supplements"), medicines: can("medicines") });
}

/** The same with any database client, for reminders and widgets: the caller says whose it is and which features are on. */
export async function supplementNutrients(db: SupabaseClient, ownerId: string, from: string, to: string, use = { supplements: true, medicines: true }): Promise<Record<string, Nutrients>> {
  const none = Promise.resolve({ data: [] as unknown[] });
  const [{ data: sups }, { data: logs }, { data: meds }, { data: doses }] = await Promise.all([
    use.supplements ? db.from("supplements").select("id, nutrients").eq("owner_id", ownerId) : none,
    use.supplements ? db.from("supplement_logs").select("supplement_id, log_date").eq("owner_id", ownerId).gte("log_date", from).lte("log_date", to).order("log_date", { ascending: false }).limit(5000) : none,
    // On a database without the nutrients column yet this errors → no rows, nothing added.
    use.medicines ? db.from("medicines").select("id, dose_amount, nutrients").eq("owner_id", ownerId) : none,
    use.medicines ? db.from("medicine_doses").select("medicine_id, scheduled_date, status").eq("owner_id", ownerId).eq("status", "taken").gte("scheduled_date", from).lte("scheduled_date", to).order("scheduled_date", { ascending: false }).limit(5000) : none,
  ]);
  const byId = new Map(((sups ?? []) as { id: string; nutrients: Record<string, unknown> | null }[]).map((s) => [s.id, s.nutrients ?? {}]));
  const days: Record<string, { nutrients: Record<string, unknown> | null }[]> = {};
  for (const l of (logs ?? []) as { supplement_id: string; log_date: string }[]) {
    const n = byId.get(l.supplement_id);
    if (n && Object.keys(n).length) (days[l.log_date] ??= []).push({ nutrients: n });
  }
  for (const [date, n] of Object.entries(
    medicineDoseNutrients(
      (meds ?? []) as { id: string; dose_amount: number; nutrients: Record<string, number> | null }[],
      (doses ?? []) as { medicine_id: string; scheduled_date: string; status: string }[],
    ),
  )) {
    (days[date] ??= []).push({ nutrients: n });
  }
  return Object.fromEntries(Object.entries(days).map(([d, list]) => [d, supplementTotals(list)]));
}

/**
 * What was taken, as extra rows beside the food, so any total over the rows includes it. Only for days that have
 * food (plus `also`, usually today): a tablet on its own doesn't make a day count as logged.
 */
export function supplementRows(byDay: Record<string, Nutrients>, tz: string, food: { eaten_at: string }[], also?: string) {
  const days = new Set(food.map((f) => localDate(f.eaten_at, tz)));
  if (also) days.add(also);
  return Object.entries(byDay)
    .filter(([d]) => days.has(d))
    .map(([d, n]) => ({ eaten_at: zonedIso(d, "12:00", tz), calories: Math.round(n.calories ?? 0), protein_g: n.protein_g ?? 0, carbs_g: n.carbs_g ?? 0, fat_g: n.fat_g ?? 0, fiber_g: n.fiber_g ?? 0 }));
}
