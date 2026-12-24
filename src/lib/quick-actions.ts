"use server";

import { exerciseContext } from "@/lib/exercise-context";
import type { LoggedSet } from "@/modules/fitness/recency";

import { getSession } from "@/lib/session";
import { addDays, localDate, localTime, todayIn } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import type { ActionResult, DailyCheckin, Medicine, MedicineDose, Supplement } from "@/lib/types";
import { revalidatePath } from "next/cache";
import { slotsForDay } from "@/modules/medicines/logic";
import { deleteBladderEvent } from "@/app/(app)/bladder/actions";
import { undoDose } from "@/app/(app)/medicines/actions";
import { toggleSupplement } from "@/app/(app)/supplements/actions";
import { supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { isDueOn } from "@/modules/schedule";

export type DueSupplement = { supplementId: string; name: string; dose: string | null; time: string | null; date: string };
export type DueDose = { medicineId: string; name: string; strength: string | null; time: string; date: string; overdue: boolean };

/** What the ＋ sheet needs, fetched only when it opens (keeps every page fast). */
export async function getQuickLogData() {
  const session = await getSession();
  const me = session.userId;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const now = localTime(new Date(), tz);
  const on = (m: string) => session.isModuleEnabled(m);
  const [meds, doses, weight, checkin, supps, suppLogs] = await Promise.all([
    on("medicines") ? session.supabase.from("medicines").select("*").eq("owner_id", me).eq("active", true) : Promise.resolve({ data: [] }),
    on("medicines") ? session.supabase.from("medicine_doses").select("*").eq("owner_id", me).eq("scheduled_date", today) : Promise.resolve({ data: [] }),
    on("body_recomp") ? session.supabase.from("body_metrics").select("weight_kg").eq("owner_id", me).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    on("checkin") ? session.supabase.from("daily_checkins").select("*").eq("owner_id", me).eq("checkin_date", today).maybeSingle() : Promise.resolve({ data: null }),
    on("supplements") ? session.supabase.from("supplements").select("*").eq("owner_id", me).eq("active", true).order("sort") : Promise.resolve({ data: [] }),
    on("supplements") ? session.supabase.from("supplement_logs").select("supplement_id").eq("owner_id", me).eq("log_date", today) : Promise.resolve({ data: [] }),
  ]);
  const takenSupps = new Set(((suppLogs.data ?? []) as { supplement_id: string }[]).map((l) => l.supplement_id));
  const sTimes = timingTimes(session.profile.supplement_times);
  const dueSupplements: DueSupplement[] = ((supps.data ?? []) as (Supplement & { created_at: string })[])
    .filter((x) => !takenSupps.has(x.id) && isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), today))
    .map((x) => ({ supplementId: x.id, name: x.name, dose: x.dose, time: sTimes[x.timing], date: today }))
    .sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  const due: DueDose[] = slotsForDay((meds.data ?? []) as Medicine[], (doses.data ?? []) as MedicineDose[], today)
    .filter((s) => !s.dose)
    .map((s) => ({ medicineId: s.medicine.id, name: s.medicine.name, strength: s.medicine.strength, time: s.time, date: today, overdue: s.time < now }))
    .slice(0, 8);
  return {
    today,
    due,
    dueSupplements,
    lastWeight: (weight.data as { weight_kg: number | null } | null)?.weight_kg ?? null,
    checkin: (checkin.data ?? null) as DailyCheckin | null,
  };
}

/** Undo for a quick log. Returns the result so the toast can say when it didn't work. */
export async function undoQuickLog(kind: "water" | "bladder" | "dose" | "supplement", id: string): Promise<ActionResult> {
  const session = await getSession();
  if (kind === "supplement") {
    // id is "supplementId|date"
    const [supplementId, date] = id.split("|");
    return toggleSupplement(supplementId, session.userId, date, false);
  }
  if (kind === "water") {
    // Your own water: deleted directly, so it works even when the bladder diary is switched off.
    const { data, error } = await session.supabase.from("fluid_intake").delete().eq("id", id).eq("owner_id", session.userId).select("id");
    if (error || !data?.length) return { error: "Couldn't undo the water. It's still logged." };
    revalidatePath("/", "layout");
    return { ok: true };
  }
  if (kind === "bladder") return deleteBladderEvent(id, session.userId);
  return undoDose(id, session.userId);
}

/** What the extra ＋ tiles need: the last lifting session, habits and chores due, your jars. Loaded when one opens. */
/** The exercise library's context for Log (your own sets, last 12 weeks). */
export async function getExerciseContext() {
  const session = await getSession();
  const today = todayIn(session.profile.timezone);
  const t = await getT(session);
  if (!session.isShown("fitness")) return null;
  const { data } = await session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", session.userId).gte("performed_on", addDays(today, -84)).order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000);
  const rows = ((data ?? []) as LoggedSet[]).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) }));
  return { today, ownerId: session.userId, ...exerciseContext(rows, today, t) };
}

export async function getQuickExtras() {
  const session = await getSession();
  const me = session.userId;
  const today = todayIn(session.profile.timezone);
  const shown = (m: string) => session.isShown(m);
  const none = Promise.resolve({ data: null });
  const [lifts, habits, habitLogs, chores, jars] = await Promise.all([
    shown("fitness") ? session.supabase.from("strength_sets").select("performed_on, exercise").eq("owner_id", me).order("performed_on", { ascending: false }).limit(300) : none,
    shown("habits") ? session.supabase.from("habits").select("id, name, icon").eq("owner_id", me).eq("active", true).order("sort") : none,
    shown("habits") ? session.supabase.from("habit_logs").select("habit_id").eq("owner_id", me).eq("log_date", today) : none,
    shown("chores") ? session.supabase.from("chores").select("id, name, emoji, next_due_on").eq("household_id", session.household.id).lte("next_due_on", today).order("next_due_on").limit(8) : none,
    shown("jars") ? session.supabase.from("jars").select("id, name, emoji, currency").is("archived_at", null).order("created_at").limit(8) : none,
  ]);
  const sets = (lifts.data ?? []) as { performed_on: string; exercise: string }[];
  const lastDay = sets.find((s) => s.performed_on < today)?.performed_on ?? null;
  const done = new Set(((habitLogs.data ?? []) as { habit_id: string }[]).map((h) => h.habit_id));
  return {
    today,
    ownerId: me,
    lastLift: lastDay ? { date: lastDay, sets: sets.filter((s) => s.performed_on === lastDay).length, names: [...new Set(sets.filter((s) => s.performed_on === lastDay).map((s) => s.exercise))].slice(0, 4) } : null,
    recentExercises: [...new Set(sets.map((s) => s.exercise))].slice(0, 6),
    habits: ((habits.data ?? []) as { id: string; name: string; icon: string | null }[]).map((h) => ({ ...h, done: done.has(h.id) })),
    chores: (chores.data ?? []) as { id: string; name: string; emoji: string | null; next_due_on: string }[],
    jars: (jars.data ?? []) as { id: string; name: string; emoji: string | null; currency: string }[],
  };
}
