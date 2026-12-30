import "server-only";

import type { AppSession } from "@/lib/session";
import { localDate } from "@/lib/dates";
import { monthRecap } from "@/modules/body/monthly";
import type { StrengthSet } from "@/modules/body/muscles";
import type { BodyMetric } from "@/lib/types";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** A month as `YYYY-MM`, moved by some months. */
export const shiftMonth = (m: string, by: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 15)).toISOString().slice(0, 7);

/** The month's body numbers for the recap page and its AI note. Reads go through the person's own RLS-bound client. */
export async function loadMonthRecap(session: AppSession, ownerId: string, month: string) {
  const tz = session.profile.timezone;
  const from = `${month}-01`, to = `${shiftMonth(month, 1)}-01`;
  const fitOn = session.isModuleEnabled("fitness") && session.accessTo("fitness", ownerId) !== "none";
  const foodOn = session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) !== "none";
  const [{ data: m }, { data: s }, { data: f }] = await Promise.all([
    session.supabase.from("body_metrics").select("measured_at, weight_kg, body_fat_pct, waist_cm").eq("owner_id", ownerId).gte("measured_at", `${shiftMonth(month, -1)}-25`).lt("measured_at", `${to}T23:59:59Z`).order("measured_at"),
    fitOn ? session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", ownerId).gte("performed_on", from).lt("performed_on", to).limit(3000) : Promise.resolve({ data: [] }),
    foodOn ? session.supabase.from("food_entries").select("eaten_at, protein_g, calories").eq("owner_id", ownerId).gte("eaten_at", `${from}T00:00:00Z`).lt("eaten_at", `${to}T00:00:00Z`).limit(5000) : Promise.resolve({ data: [] }),
  ]);
  const metrics = (m ?? []) as Pick<BodyMetric, "measured_at" | "weight_kg" | "body_fat_pct" | "waist_cm">[];
  const pts = (k: "weight_kg" | "body_fat_pct" | "waist_cm") => [...new Map(metrics.filter((x) => x[k] != null).map((x) => [localDate(x.measured_at, tz), Number(x[k])])).entries()].map(([date, value]) => ({ date, value }));
  const sets = ((s ?? []) as StrengthSet[]).map((x) => ({ ...x, weight_kg: x.weight_kg === null ? null : Number(x.weight_kg) }));
  const weights = pts("weight_kg");
  const recap = monthRecap({ month, weights, waist: pts("waist_cm"), bodyFat: pts("body_fat_pct"), sets });
  const byDay = new Map<string, { p: number; k: number }>();
  const meals = (f ?? []) as { eaten_at: string; protein_g: number | null; calories: number | null }[];
  const supps = foodOn ? await supplementNutrientsByDay(session, ownerId, from, to) : {};
  for (const e of [...meals, ...supplementRows(supps, tz, meals)]) {
    const d = localDate(e.eaten_at, tz);
    const x = byDay.get(d) ?? { p: 0, k: 0 };
    x.p += Number(e.protein_g ?? 0);
    x.k += Number(e.calories ?? 0);
    byDay.set(d, x);
  }
  const days = [...byDay.values()];
  const food = days.length ? { loggedDays: days.length, avgProtein: Math.round(days.reduce((a, d) => a + d.p, 0) / days.length), avgKcal: Math.round(days.reduce((a, d) => a + d.k, 0) / days.length) } : null;
  // For "Play my month": the month's weigh-ins, sets and protein per logged day.
  return { recap, food, sets, weights: weights.filter((p) => p.date.startsWith(month)).map((p) => p.value), proteinPerDay: days.map((d) => Math.round(d.p)) };
}
