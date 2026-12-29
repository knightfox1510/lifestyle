import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localTime, zonedIso } from "@/lib/dates";
import { startTime, type LogRow } from "@/modules/fitness/log";

export type LogKind = "food" | "water" | "dose" | "supplement" | "weight" | "workout" | "lifts" | "sleep" | "nap";
export type LogEntry = {
  kind: LogKind;
  /** HH:MM; null for the night's sleep (shown first). */
  at: string | null;
  title: string;
  detail: string | null;
  /** Row ids whose time "When?" can move (a group of drinks moves together). */
  ids: string[];
};
/** The kinds whose time can be changed, and their table and time column. */
export const MOVABLE = { food: ["food_entries", "eaten_at", "food_diary"], water: ["fluid_intake", "occurred_at", null], dose: ["medicine_doses", "taken_at", "medicines"], weight: ["body_metrics", "measured_at", "body_recomp"], workout: ["workout_logs", "started_at", "fitness"] } as const;

/**
 * Everything you logged on a day, in time order: meals, drinks (grouped within half an hour), medicine doses,
 * supplements, weigh-ins, workouts, lifting, last night's sleep and naps. Alcohol is left out (it's private).
 * Only modules you see; your own day only.
 */
export async function loadDayLog(session: AppSession, date: string): Promise<LogEntry[]> {
  const me = session.userId;
  const tz = session.profile.timezone;
  const db = session.supabase;
  const on = (m: string) => session.isModuleEnabled(m) && session.isShown(m);
  // The day's exact bounds in your time zone (not the padded start the other loaders filter afterwards).
  const from = zonedIso(date, "00:00", tz);
  const to = zonedIso(addDays(date, 1), "00:00", tz);
  const none = Promise.resolve({ data: [] as unknown[] });
  const [food, water, doses, supps, weights, workouts, lifts, wear] = await Promise.all([
    on("food_diary") ? db.from("food_entries").select("id, eaten_at, meal, description, calories").eq("owner_id", me).gte("eaten_at", from).lt("eaten_at", to).order("eaten_at").limit(200) : none,
    db.from("fluid_intake").select("id, occurred_at, volume_ml, drink").eq("owner_id", me).gte("occurred_at", from).lt("occurred_at", to).neq("drink", "alcohol").order("occurred_at").limit(300),
    on("medicines") ? db.from("medicine_doses").select("id, taken_at, status, medicines(name)").eq("owner_id", me).eq("scheduled_date", date).eq("status", "taken").limit(100) : none,
    on("supplements") ? db.from("supplement_logs").select("taken_at, supplements(name)").eq("owner_id", me).eq("log_date", date).limit(100) : none,
    on("body_recomp") ? db.from("body_metrics").select("id, measured_at, weight_kg").eq("owner_id", me).gte("measured_at", from).lt("measured_at", to).not("weight_kg", "is", null).limit(10) : none,
    on("fitness") ? db.from("workout_logs").select("id, performed_on, created_at, started_at, external_id, title, duration_minutes").eq("owner_id", me).eq("performed_on", date).eq("status", "done").limit(100) : none,
    on("fitness") ? db.from("strength_sets").select("created_at, exercise").eq("owner_id", me).eq("performed_on", date).order("created_at").limit(200) : none,
    on("wearables") ? db.from("wearable_daily").select("sleep_minutes, nap_minutes, nap_at").eq("owner_id", me).eq("day", date).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const at = (iso: string | null) => (iso ? localTime(iso, tz) : null);
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  const out: LogEntry[] = [];

  const w = wear.data as { sleep_minutes: number | null; nap_minutes?: number | null; nap_at?: string | null } | null;
  if (w?.sleep_minutes) out.push({ kind: "sleep", at: null, title: "Slept {d}", detail: null, ids: [] });
  for (const f of (food.data ?? []) as { id: string; eaten_at: string; meal: string; description: string; calories: number | null }[]) {
    out.push({ kind: "food", at: at(f.eaten_at), title: f.description, detail: [f.meal, f.calories != null ? `${Math.round(Number(f.calories))} kcal` : null].filter(Boolean).join(" · "), ids: [f.id] });
  }
  // Drinks within half an hour of each other are one row (the total in ml is its detail).
  const drinks = (water.data ?? []) as { id: string; occurred_at: string; volume_ml: number }[];
  let cur: { start: string; last: number; ml: number; ids: string[] } | null = null;
  for (const d of drinks) {
    const t = Date.parse(d.occurred_at);
    if (cur && t - cur.last <= 30 * 60_000) {
      cur.ml += Number(d.volume_ml);
      cur.ids.push(d.id);
      cur.last = t;
      continue;
    }
    if (cur) out.push({ kind: "water", at: cur.start, title: "Water {ml} ml", detail: String(cur.ml), ids: cur.ids });
    cur = { start: at(d.occurred_at)!, last: t, ml: Number(d.volume_ml), ids: [d.id] };
  }
  if (cur) out.push({ kind: "water", at: cur.start, title: "Water {ml} ml", detail: String(cur.ml), ids: cur.ids });
  for (const d of (doses.data ?? []) as { id: string; taken_at: string | null; medicines: { name: string } | null }[]) {
    if (d.taken_at) out.push({ kind: "dose", at: at(d.taken_at), title: d.medicines?.name ?? "Medicine", detail: null, ids: [d.id] });
  }
  for (const s of (supps.data ?? []) as { taken_at: string | null; supplements: { name: string } | null }[]) {
    if (s.taken_at) out.push({ kind: "supplement", at: at(s.taken_at), title: s.supplements?.name ?? "Supplement", detail: null, ids: [] });
  }
  for (const m of (weights.data ?? []) as { id: string; measured_at: string; weight_kg: number }[]) {
    out.push({ kind: "weight", at: at(m.measured_at), title: "Weighed {kg} kg", detail: String(Number(m.weight_kg)), ids: [m.id] });
  }
  // The same start time as on Body: what you set, else your band's, else worked out from when you logged it.
  for (const x of (workouts.data ?? []) as (Omit<LogRow, "kind">)[]) {
    out.push({ kind: "workout", at: startTime(x, tz), title: x.title, detail: x.duration_minutes ? `${x.duration_minutes} min` : null, ids: [x.id] });
  }
  const sets = (lifts.data ?? []) as { created_at: string; exercise: string }[];
  if (sets.length) out.push({ kind: "lifts", at: at(sets[0].created_at), title: "Lifting · {n} sets", detail: String(sets.length), ids: [] });
  if (w?.nap_minutes) out.push({ kind: "nap", at: w.nap_at?.slice(0, 5) ?? null, title: "Nap {d}", detail: hm(w.nap_minutes), ids: [] });
  const sleep = out.find((x) => x.kind === "sleep");
  if (sleep && w?.sleep_minutes) sleep.detail = hm(w.sleep_minutes);
  return out.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
}
