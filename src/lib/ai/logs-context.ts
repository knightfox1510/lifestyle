import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import { emptyKcalByDay } from "@/lib/empty-kcal";

/**
 * Your own last 60 days, one line a day, so Ask AI can answer questions like "how did my sleep affect my lifts?".
 * Numbers only: no journal, private log, check-in notes, meal descriptions or photos. Only your own data.
 */
export async function buildLogsContext(session: AppSession, today: string, days = 60): Promise<{ text: string; days: number }> {
  const me = session.userId;
  const tz = session.profile.timezone;
  const from = addDays(today, -(days - 1));
  const on = (k: string) => session.isModuleEnabled(k);
  const none = Promise.resolve({ data: null });
  const [w, wear, food, water, sets, chk] = await Promise.all([
    on("body_recomp") ? session.supabase.from("body_metrics").select("measured_at, weight_kg, body_fat_pct").eq("owner_id", me).gte("measured_at", startOfLocalDayIso(from)).order("measured_at") : none,
    on("wearables") ? session.supabase.from("wearable_daily").select("day, sleep_minutes, steps, resting_hr_bpm").eq("owner_id", me).gte("day", from) : none,
    on("food_diary") ? session.supabase.from("food_entries").select("eaten_at, calories, protein_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(from)).limit(20000) : none,
    session.supabase.from("fluid_intake").select("occurred_at, volume_ml, drink").eq("owner_id", me).gte("occurred_at", startOfLocalDayIso(from)).limit(20000),
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on, exercise, weight_kg, reps").eq("owner_id", me).gte("performed_on", from).limit(20000) : none,
    on("checkin") ? session.supabase.from("daily_checkins").select("checkin_date, sleep_hours, sleep_quality, mood, energy, stress").eq("owner_id", me).gte("checkin_date", from) : none,
  ]);
  type Row = { weight?: number[]; fat?: number; sleepH?: number; steps?: number; rhr?: number; kcal?: number; protein?: number; water?: number; sets?: number; top?: Map<string, number>; sq?: number; mood?: number; energy?: number; stress?: number };
  const rows = new Map<string, Row>();
  const at = (d: string) => rows.get(d) ?? (rows.set(d, {}), rows.get(d)!);
  for (const r of (w.data ?? []) as { measured_at: string; weight_kg: number | null; body_fat_pct: number | null }[]) {
    const d = at(localDate(r.measured_at, tz));
    if (r.weight_kg != null) (d.weight ??= []).push(Number(r.weight_kg));
    if (r.body_fat_pct != null) d.fat = Number(r.body_fat_pct);
  }
  for (const r of (wear.data ?? []) as { day: string; sleep_minutes: number | null; steps: number | null; resting_hr_bpm: number | null }[]) {
    const d = at(r.day);
    if (r.sleep_minutes != null) d.sleepH = Math.round((r.sleep_minutes / 60) * 10) / 10;
    if (r.steps != null) d.steps = r.steps;
    if (r.resting_hr_bpm != null) d.rhr = r.resting_hr_bpm;
  }
  for (const r of (food.data ?? []) as { eaten_at: string; calories: number | null; protein_g: number | null }[]) {
    const d = at(localDate(r.eaten_at, tz));
    d.kcal = (d.kcal ?? 0) + Number(r.calories ?? 0);
    d.protein = (d.protein ?? 0) + Number(r.protein_g ?? 0);
  }
  // Drinks' calories only with "Let the AI coach count my drinks" on.
  for (const [day, k] of await emptyKcalByDay(session, me, from, today, { forAi: true })) { const d = at(day); d.kcal = (d.kcal ?? 0) + k; }
  for (const r of (water.data ?? []) as { occurred_at: string; volume_ml: number; drink: string }[]) if (r.drink !== "alcohol") { const d = at(localDate(r.occurred_at, tz)); d.water = (d.water ?? 0) + r.volume_ml; }
  for (const r of (sets.data ?? []) as { performed_on: string; exercise: string; weight_kg: number | null; reps: number }[]) {
    const d = at(r.performed_on);
    d.sets = (d.sets ?? 0) + 1;
    // Best estimated one-rep max per exercise that day (Epley).
    if (r.weight_kg) { const e = Number(r.weight_kg) * (1 + r.reps / 30); d.top ??= new Map(); if (e > (d.top.get(r.exercise) ?? 0)) d.top.set(r.exercise, e); }
  }
  for (const r of (chk.data ?? []) as { checkin_date: string; sleep_hours: number | null; sleep_quality: number | null; mood: number | null; energy: number | null; stress: number | null }[]) {
    const d = at(r.checkin_date);
    if (r.sleep_hours != null && d.sleepH == null) d.sleepH = Number(r.sleep_hours);
    Object.assign(d, { sq: r.sleep_quality ?? undefined, mood: r.mood ?? undefined, energy: r.energy ?? undefined, stress: r.stress ?? undefined });
  }
  if (!rows.size) return { text: "", days: 0 };
  const n = (v: number | undefined, dp = 0) => (v == null ? "" : String(Math.round(v * 10 ** dp) / 10 ** dp));
  const lines = [...rows.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => [
    date, d.weight?.length ? n(d.weight.reduce((a, b) => a + b, 0) / d.weight.length, 1) : "", n(d.fat, 1), n(d.sleepH, 1), n(d.steps), n(d.rhr), n(d.kcal), n(d.protein), n(d.water), n(d.sets),
    d.top ? [...d.top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ex, e]) => `${ex} ${Math.round(e)}`).join("; ") : "", n(d.sq), n(d.mood), n(d.energy), n(d.stress),
  ].join(","));
  const text = [
    `## My daily logs, last ${days} days (blank = not logged)`,
    "Columns: date, weight_kg, body_fat_pct, sleep_h, steps, resting_hr, kcal, protein_g, water_ml, strength_sets, best lifts that day (exercise and estimated 1-rep max in kg), sleep_quality/mood/energy/stress (1-5).",
    "When I ask about patterns, compare days or weeks from this table, give numbers, and say when there's too little data to tell.",
    "date,weight,fat,sleep_h,steps,rhr,kcal,protein,water,sets,lifts,sleep_q,mood,energy,stress",
    ...lines,
  ].join("\n");
  return { text, days: rows.size };
}
