import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import { movers, weeks, type Daily } from "@/modules/body/movers";
import { proteinTarget } from "@/modules/body/recomp";
import { emptyKcalByDay } from "@/lib/empty-kcal";

/** Your last 16 weeks, day by day, and the habits that line up with your weight moving. Only what you can see. */
export async function loadMovers(session: AppSession, ownerId: string, today: string) {
  const tz = session.profile.timezone;
  const from = addDays(today, -7 * 18);
  const can = (k: string) => session.isModuleEnabled(k) && session.accessTo(k, ownerId) !== "none";
  const none = Promise.resolve({ data: null });
  const [m, wear, food, lifts, goal, ng] = await Promise.all([
    session.supabase.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", ownerId).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(from)).order("measured_at"),
    can("wearables") ? session.supabase.from("wearable_daily").select("day, sleep_minutes, steps").eq("owner_id", ownerId).gte("day", from) : none,
    can("food_diary") ? session.supabase.from("food_entries").select("eaten_at, protein_g, calories").eq("owner_id", ownerId).gte("eaten_at", startOfLocalDayIso(from)).limit(20000) : none,
    can("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", ownerId).gte("performed_on", from) : none,
    session.supabase.from("body_goals").select("start_weight_kg, target_weight_kg").eq("owner_id", ownerId).maybeSingle(),
    can("food_diary") ? session.supabase.from("nutrition_goals").select("protein_g").eq("owner_id", ownerId).maybeSingle() : none,
  ]);
  const days = new Map<string, Daily & { ws: number[] }>();
  const at = (d: string) => days.get(d) ?? (days.set(d, { date: d, ws: [] }), days.get(d)!);
  for (const r of (m.data ?? []) as { measured_at: string; weight_kg: number }[]) at(localDate(r.measured_at, tz)).ws.push(Number(r.weight_kg));
  for (const r of (wear.data ?? []) as { day: string; sleep_minutes: number | null; steps: number | null }[]) Object.assign(at(r.day), { sleepMin: r.sleep_minutes, steps: r.steps });
  for (const r of (food.data ?? []) as { eaten_at: string; protein_g: number | null; calories: number | null }[]) {
    const d = at(localDate(r.eaten_at, tz));
    d.protein = (d.protein ?? 0) + Number(r.protein_g ?? 0);
    d.kcal = (d.kcal ?? 0) + Number(r.calories ?? 0);
  }
  // Drinks' empty calories count towards intake (number only).
  for (const [day, k] of await emptyKcalByDay(session, ownerId, from, today)) { const d = at(day); d.kcal = (d.kcal ?? 0) + k; }
  for (const r of (lifts.data ?? []) as { performed_on: string }[]) at(r.performed_on).lifted = true;
  const list = [...days.values()].map((d) => ({ ...d, weight: d.ws.length ? d.ws.reduce((a, b) => a + b, 0) / d.ws.length : null }));
  const g = goal.data as { start_weight_kg: number | null; target_weight_kg: number | null } | null;
  const dir = g?.start_weight_kg != null && g.target_weight_kg != null && Number(g.target_weight_kg) > Number(g.start_weight_kg) ? "gain" : "lose";
  const latest = list.filter((d) => d.weight != null).at(-1)?.weight ?? null;
  const pGoal = (ng.data as { protein_g: number | null } | null)?.protein_g ?? (latest !== null ? proteinTarget(latest) : null);
  const ws = weeks(list, today, 16, pGoal);
  return { weeks: ws.length, movers: movers(ws, dir) };
}
