import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, lastNDays, localDate, localTime, startOfLocalDayIso } from "@/lib/dates";
import type { Medicine, MedicineDose, NotificationPrefs, Supplement, SupplementLog } from "@/lib/types";
import { supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { isDueOn } from "@/modules/schedule";
import { doseLabel, slotsForDay } from "@/modules/medicines/logic";
import { stepOn } from "@/modules/medicines/cycle";
import { MAIN_MEALS, dayClosed, rings, type Ring } from "@/modules/engagement/rings";
import { dayGoalInputs, skipKey } from "@/modules/engagement/day-goals";

export type ArcEvent = { time: string; kind: "water" | "food" | "meds" | "check" };
export type DayStatus = { date: string; rings: Ring[]; closed: boolean; any: boolean; /** The day's one-line note. */ note?: string | null; /** When it was closed with "Close my day". */ closedAt?: string | null };
export type DayClose = { day: string; closed_at: string | null; note: string | null; skipped: string[] };

/** `water: false` when the person viewing can't see this person's water (not shared). */
type Enabled = { medicines: boolean; food: boolean; checkin: boolean; supplements?: boolean; water?: boolean };

/**
 * Everything the day view needs for one person over the last `days` days:
 * per-day goals (closed or not), today's events for the day arc, and the
 * raw bits for "next up". Works with the user's client (RLS) or the admin
 * client (reminder job).
 */
export async function loadDays(
  db: SupabaseClient,
  ownerId: string,
  opts: { tz: string; today: string; days: number; enabled: Enabled; waterTarget: number; supplementTimes?: Record<string, string> | null },
) {
  const { tz, today, enabled } = opts;
  const dayList = lastNDays(today, opts.days);
  const from = startOfLocalDayIso(dayList[0]);
  const none = Promise.resolve({ data: [] as unknown[] });
  const [fl, fd, md, ds, ci, sp, sl, dc] = await Promise.all([
    enabled.water === false ? none : db.from("fluid_intake").select("volume_ml, occurred_at, drink").eq("owner_id", ownerId).gte("occurred_at", from).limit(3000),
    enabled.food ? db.from("food_entries").select("eaten_at, meal").eq("owner_id", ownerId).gte("eaten_at", from).limit(3000) : none,
    enabled.medicines ? db.from("medicines").select("*").eq("owner_id", ownerId).eq("active", true) : none,
    enabled.medicines ? db.from("medicine_doses").select("*").eq("owner_id", ownerId).gte("scheduled_date", dayList[0]) : none,
    enabled.checkin ? db.from("daily_checkins").select("checkin_date, updated_at, sleep_quality, mood, energy, stress").eq("owner_id", ownerId).gte("checkin_date", dayList[0]) : none,
    enabled.supplements ? db.from("supplements").select("*").eq("owner_id", ownerId).eq("active", true) : none,
    enabled.supplements ? db.from("supplement_logs").select("supplement_id, log_date, taken_at").eq("owner_id", ownerId).gte("log_date", dayList[0]) : none,
    // Closed days: what was skipped on purpose, the day's note.
    db.from("day_closes").select("day, closed_at, note, skipped").eq("owner_id", ownerId).gte("day", dayList[0]).lte("day", today),
  ]);
  const closes = new Map(((dc.data ?? []) as DayClose[]).map((c) => [c.day, c]));
  const skippedOn = (date: string) => new Set(closes.get(date)?.skipped ?? []);
  const supps = (sp.data ?? []) as (Supplement & { created_at: string })[];
  const times = timingTimes(opts.supplementTimes);
  const suppLogs = (sl.data ?? []) as Pick<SupplementLog, "supplement_id" | "log_date" | "taken_at">[];
  // A supplement counts on the days it's due (every day, chosen weekdays or every N days), from when it started.
  const suppsOn = (date: string) => supps.filter((x) => isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), date));
  const fluids = (fl.data ?? []) as { volume_ml: number; occurred_at: string; drink: string }[];
  const foods = (fd.data ?? []) as { eaten_at: string; meal: string }[];
  const meds = (md.data ?? []) as Medicine[];
  const doses = (ds.data ?? []) as MedicineDose[];
  // A check-in counts once all four scales are answered (each tap saves on its own, so a half-done one isn't "done").
  const checkins = ((ci.data ?? []) as { checkin_date: string; updated_at: string; sleep_quality: number | null; mood: number | null; energy: number | null; stress: number | null }[]).filter(
    (c) => c.sleep_quality != null && c.mood != null && c.energy != null && c.stress != null,
  );

  const statuses: DayStatus[] = dayList.map((date) => {
    const water = fluids.filter((f) => f.drink !== "alcohol" && localDate(f.occurred_at, tz) === date).reduce((a, f) => a + f.volume_ml, 0);
    const meals = new Set(foods.filter((f) => localDate(f.eaten_at, tz) === date && (MAIN_MEALS as readonly string[]).includes(f.meal)).map((f) => f.meal));
    const slots = enabled.medicines ? slotsForDay(meds.filter((m) => m.start_date <= date), doses, date) : [];
    const checked = checkins.some((c) => c.checkin_date === date);
    // Medicines and supplements share one ring; anything skipped on purpose leaves the goals.
    const rs = rings(
      dayGoalInputs({
        enabled: { water: enabled.water !== false, food: enabled.food, meds: Boolean(enabled.medicines || enabled.supplements), checkin: enabled.checkin },
        waterMl: water,
        waterTarget: opts.waterTarget,
        meals,
        slots: slots.map((s) => ({ medicineId: s.medicine.id, time: s.time, status: s.dose?.status ?? null })),
        supps: suppsOn(date).map((x) => ({ id: x.id, taken: suppLogs.some((l) => l.supplement_id === x.id && l.log_date === date) })),
        checked,
        skipped: skippedOn(date),
      }),
    );
    const close = closes.get(date);
    return { date, rings: rs, closed: dayClosed(rs), any: water > 0 || meals.size > 0 || checked || slots.some((s) => s.dose) || suppLogs.some((l) => l.log_date === date), note: close?.note ?? null, closedAt: close?.closed_at ?? null };
  });

  const todayFluids = fluids.filter((f) => localDate(f.occurred_at, tz) === today);
  const events: ArcEvent[] = [
    ...todayFluids.map((f) => ({ time: localTime(f.occurred_at, tz), kind: "water" as const })),
    ...foods.filter((f) => localDate(f.eaten_at, tz) === today).map((f) => ({ time: localTime(f.eaten_at, tz), kind: "food" as const })),
    ...doses.filter((d) => d.scheduled_date === today && d.status === "taken").map((d) => ({ time: localTime(d.taken_at, tz), kind: "meds" as const })),
    ...suppLogs.filter((l) => l.log_date === today).map((l) => ({ time: localTime(l.taken_at, tz), kind: "meds" as const })),
    ...checkins.filter((c) => c.checkin_date === today).map((c) => ({ time: localTime(c.updated_at, tz), kind: "check" as const })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const todaySlots = enabled.medicines ? slotsForDay(meds, doses, today) : [];
  const skippedToday = skippedOn(today);
  const tomorrow = addDays(today, 1);
  return {
    statuses,
    today: statuses.at(-1)!,
    events,
    waterMl: todayFluids.filter((f) => f.drink !== "alcohol").reduce((a, f) => a + f.volume_ml, 0),
    /** Meals logged today, plus ones skipped on purpose (so they aren't suggested). */
    mealsToday: [...new Set([...foods.filter((f) => localDate(f.eaten_at, tz) === today).map((f) => f.meal), ...MAIN_MEALS.filter((m) => skippedToday.has(skipKey.meal(m)))])],
    checkinToday: checkins.some((c) => c.checkin_date === today) || skippedToday.has(skipKey.check),
    /** Today's check-in mood (1–5), for the sky's weather; null without a check-in. */
    moodToday: checkins.find((c) => c.checkin_date === today)?.mood ?? null,
    /** The day's close record (note, skipped items), if any. */
    close: closes.get(today) ?? null,
    /** The first things on tomorrow's schedule, for the "after closing" view. */
    tomorrow: {
      date: tomorrow,
      doses: enabled.medicines ? slotsForDay(meds.filter((m) => m.start_date <= tomorrow), [], tomorrow).map((s) => ({ name: s.medicine.name, time: s.time, ...look(s.medicine) })) : [],
      supplements: suppsOn(tomorrow).map((x) => ({ name: x.name, time: times[x.timing], ...look(x) })),
    },
    dueDoses: todaySlots.filter((s) => !s.dose && !skippedToday.has(skipKey.dose(s.medicine.id, s.time))).map((s) => ({ medicineId: s.medicine.id, name: s.medicine.name, strength: s.medicine.strength, time: s.time, ...look(s.medicine) })),
    /** Everything due today for the medicines card on Today: each dose with its amount, and the supplements. */
    medsCard: {
      doses: todaySlots.filter((s) => !skippedToday.has(skipKey.dose(s.medicine.id, s.time))).map((s) => {
        const st = stepOn(s.medicine, today);
        return {
          medicineId: s.medicine.id, name: s.medicine.name, strength: s.medicine.strength, time: s.time,
          amount: doseLabel(s.medicine, today),
          note: [s.medicine.instructions, st ? `day ${st.day} of ${st.of}` : null].filter(Boolean).join(" · ") || null,
          ...look(s.medicine), doseId: s.dose?.id ?? null, status: s.dose?.status ?? null,
        };
      }),
      supplements: suppsOn(today).filter((x) => !skippedToday.has(skipKey.supp(x.id))).map((x) => ({
        supplementId: x.id, name: x.name, dose: x.dose, timing: x.timing, time: times[x.timing] ?? null,
        taken: suppLogs.some((l) => l.supplement_id === x.id && l.log_date === today), ...look(x),
      })),
    },
    /** Supplements not ticked yet today, with the clock time of their timing (null = any time). */
    dueSupplements: suppsOn(today)
      .filter((x) => !suppLogs.some((l) => l.supplement_id === x.id && l.log_date === today) && !skippedToday.has(skipKey.supp(x.id)))
      .map((x) => ({ supplementId: x.id, name: x.name, dose: x.dose, timing: x.timing, time: times[x.timing], ...look(x) })),
    week: lastNDays(today, 7).map((d) => statuses.find((s) => s.date === d) ?? { date: d, rings: [], closed: false, any: false, note: null, closedAt: null }),
  };
}

/** How a medicine/supplement looks, for its icon. */
const look = (m: object) => ({ pillShape: (m as { pill_shape?: string | null }).pill_shape ?? null, pillColor: (m as { pill_color?: string | null }).pill_color ?? null });

export type DayData = Awaited<ReturnType<typeof loadDays>>;

/** Water target and reminder window for a person (prefs → nutrition goal → 2000 ml). */
export async function waterSettings(db: SupabaseClient, ownerId: string) {
  const [{ data: prefs }, { data: goal }] = await Promise.all([
    db.from("notification_prefs").select("water_target_ml, water_start, water_end").eq("user_id", ownerId).maybeSingle(),
    db.from("nutrition_goals").select("water_ml").eq("owner_id", ownerId).maybeSingle(),
  ]);
  const p = prefs as Pick<NotificationPrefs, "water_target_ml" | "water_start" | "water_end"> | null;
  return {
    target: p?.water_target_ml ?? (goal as { water_ml: number | null } | null)?.water_ml ?? 2000,
    start: (p?.water_start ?? "08:00").slice(0, 5),
    end: (p?.water_end ?? "19:30").slice(0, 5),
  };
}

