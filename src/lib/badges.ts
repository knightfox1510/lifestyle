import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localDate, startOfLocalDayIso } from "@/lib/dates";
import { activityFor } from "@/lib/engagement";
import { badges, longestRun, type BadgeStats } from "@/modules/engagement/badges";
import { prEvents, type LiftRow } from "@/modules/body/records";
import { setsByMuscle, type StrengthSet } from "@/modules/body/muscles";
import { camps, climbAt } from "@/modules/body/climb";
import { proteinTarget } from "@/modules/body/recomp";
import { weekStartOf } from "@/modules/fitness/goals";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

const BIG = ["chest", "lats", "upper_back", "shoulders", "quads", "hamstrings", "glutes"] as const;

/** Weeks in which every big muscle got 10+ hard sets. */
export function balancedWeeks(sets: StrengthSet[]): number {
  const byWeek = new Map<string, StrengthSet[]>();
  for (const s of sets) {
    const w = weekStartOf(s.performed_on);
    byWeek.set(w, [...(byWeek.get(w) ?? []), s]);
  }
  let n = 0;
  for (const [w, list] of byWeek) {
    const by = setsByMuscle(list, w);
    if (BIG.every((m) => by[m] >= 10)) n++;
  }
  return n;
}

/** Your badges, from your own data (badges are personal: always the signed-in person). */
export async function loadBadges(session: AppSession, today: string) {
  const me = session.userId;
  const db = session.supabase;
  const on = (m: string) => session.isModuleEnabled(m);
  const none = Promise.resolve({ data: null, count: null });
  const count = (table: string, col = "owner_id") => db.from(table).select("*", { count: "exact", head: true }).eq(col, me);
  const tz = session.profile.timezone;
  const partner = session.partner?.user_id ?? null;

  const [act, partnerAct, closes, doses, meals, food, ng, metrics, goal, lifts, journal, goalsDone, focus, jars, jarEntries, cheers, ms] = await Promise.all([
    activityFor(session, me, today),
    partner ? activityFor(session, partner, today) : Promise.resolve(null),
    db.from("day_closes").select("*", { count: "exact", head: true }).eq("owner_id", me).not("closed_at", "is", null),
    on("medicines") ? count("medicine_doses").eq("status", "taken") : none,
    on("food_diary") ? count("food_entries") : none,
    on("food_diary") ? db.from("food_entries").select("eaten_at, protein_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(addDays(today, -400))).limit(20000) : none,
    on("food_diary") ? db.from("nutrition_goals").select("protein_g").eq("owner_id", me).maybeSingle() : none,
    on("body_recomp") ? db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", me).not("weight_kg", "is", null).order("measured_at") : none,
    on("body_recomp") ? db.from("body_goals").select("start_weight_kg, target_weight_kg, milestones").eq("owner_id", me).maybeSingle() : none,
    on("fitness") ? db.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", me).order("performed_on").limit(20000) : none,
    on("journal") ? count("journal_entries") : none,
    on("goals") ? count("goals").eq("status", "done") : none,
    on("goals") ? count("focus_sessions") : none,
    on("jars") ? db.from("jars").select("id, target") : none,
    on("jars") ? db.from("jar_entries").select("jar_id, amount").limit(20000) : none,
    partner ? db.from("cheers").select("*", { count: "exact", head: true }).eq("from_user", me) : none,
    db.from("milestones").select("key").eq("user_id", me),
  ]);

  const weights = ((metrics.data ?? null) as { measured_at: string; weight_kg: number }[] | null);
  const latest = weights?.length ? Number(weights.at(-1)!.weight_kg) : null;
  const g = goal.data as { start_weight_kg: number | null; target_weight_kg: number | null; milestones: number[] } | null;
  const start = g?.start_weight_kg != null ? Number(g.start_weight_kg) : weights?.length ? Number(weights[0].weight_kg) : null;
  const target = g?.target_weight_kg != null ? Number(g.target_weight_kg) : null;
  const climb = start !== null && target !== null && latest !== null && start !== target ? { camps: camps(start, target, latest, g?.milestones ?? []), at: climbAt(start, target, latest) } : null;

  let proteinDays: number | null = null;
  if (food.data) {
    const goalP = (ng.data as { protein_g: number | null } | null)?.protein_g ?? (latest !== null ? proteinTarget(latest) : null);
    const per = new Map<string, number>();
    const rows = food.data as { eaten_at: string; protein_g: number | null }[];
    for (const e of [...rows, ...supplementRows(await supplementNutrientsByDay(session, me, addDays(today, -400), today), tz, rows)]) {
      const d = localDate(e.eaten_at, tz);
      per.set(d, (per.get(d) ?? 0) + Number(e.protein_g ?? 0));
    }
    proteinDays = goalP ? [...per.values()].filter((p) => p >= goalP).length : 0;
  }

  const sets = lifts.data ? (lifts.data as LiftRow[]).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) })) : null;
  let jarsFilled: number | null = null;
  if (jars.data) {
    const sum = new Map<string, number>();
    for (const e of (jarEntries.data ?? []) as { jar_id: string; amount: number }[]) sum.set(e.jar_id, (sum.get(e.jar_id) ?? 0) + Number(e.amount));
    jarsFilled = (jars.data as { id: string; target: number }[]).filter((j) => (sum.get(j.id) ?? 0) >= Number(j.target)).length;
  }

  const stats: BadgeStats = {
    closedDays: closes.count ?? 0,
    // The forgiving streak you're on now, or your longest unbroken run, whichever is longer.
    bestStreak: Math.max(act.streak, longestRun(act.dates)),
    doses: doses.count,
    meals: meals.count,
    proteinDays,
    weighIns: weights ? weights.length : null,
    campsReached: climb ? climb.camps.filter((c) => c.reached).length : weights ? 0 : null,
    summit: climb ? climb.at >= 1 : weights ? false : null,
    sets: sets ? sets.length : null,
    records: sets ? prEvents(sets).length : null,
    balancedWeeks: sets ? balancedWeeks(sets) : null,
    journalEntries: journal.count,
    goalsDone: goalsDone.count,
    focusSessions: focus.count,
    jarsFilled,
    cheersSent: partner ? cheers.count ?? 0 : null,
    inStepDays: partnerAct ? longestRun([...act.dates].filter((d) => partnerAct.dates.has(d))) : null,
    milestones: new Set(((ms.data ?? []) as { key: string }[]).map((m) => m.key)),
  };
  return badges(stats);
}

