import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { jarReminder } from "@/modules/jars/remind";
import { usualMealTimes } from "@/modules/food/usual-times";
import { skipKey } from "@/modules/engagement/day-goals";
import { refillInfo } from "@/modules/medicines/logic";
import { retestsDue } from "@/modules/medical/labs";
import { notifyUser, type PushMessage } from "@/lib/push";
import { addDays, dayOfWeek, localDate, localTime, startOfLocalDayIso } from "@/lib/dates";
import { doseLabel, isScheduledOn, timesOn } from "@/modules/medicines/logic";
import { doseChangeTomorrow } from "@/modules/medicines/cycle";
import { testReminder, type PlannedTest } from "@/modules/medical/planned";
import { TIMING_LABEL, supplementRepeat, timingTimes } from "@/modules/supplements/meta";
import { isDueOn } from "@/modules/schedule";
import { nextOccurrence } from "@/modules/occasions/logic";
import type { Occasion, LabResult } from "@/lib/types";
import { daysUntil } from "@/modules/pantry/match";
import { digestInputs, generateDigest, saveDigest, weekStart } from "@/lib/digest";
import { collectBatches, submitBatch } from "@/lib/ai/batch";
import { applySeasons, seasonPrompt, seasonShows, type SeasonShow } from "@/lib/watch-seasons";
import { seasonCheckSchema } from "@/lib/ai/watch-schemas";
import { toGeminiSchema } from "@/lib/ai/schemas";
import { goalNudge, weekStartOf, withLiftDays, type FitnessGoal } from "@/modules/fitness/goals";
import { KIND_META } from "@/modules/fitness/meta";
import { loadDays, waterSettings } from "@/lib/today";
import { choresNudge, journalNudge, morningNudge } from "@/modules/planner/nudges";
import { photoNudge, proteinNudge, weighInNudge } from "@/modules/body/nudges";
import { proteinTarget } from "@/modules/body/recomp";
import { dayNum } from "@/modules/goals/logic";
import { serviceSession } from "@/lib/service-session";
import type { FitnessClass, Medicine, NotificationPrefs, Profile, Supplement, WorkoutKind, WorkoutLog } from "@/lib/types";

/** When the weekly-goal nudge goes out (local time): early evening, still time for a walk or the gym. */
const GOAL_NUDGE_MINUTES = 18 * 60 + 30;
import { makeT, isLang } from "@/lib/i18n/core";
import { logAppError } from "@/lib/error-log";
import { loadMeetings } from "@/lib/calendar/feed";
import { busyBlocks } from "@/modules/calendar/day";
import { clock, daySchedule } from "@/modules/recomp/schedule";
import { dueDayReminders } from "@/modules/notifications/day-plan";
import { sessionDone, type DoneLog } from "@/modules/recomp/done";
import { dowOf, planDayOn, planStepsToday, type BodyPlan } from "@/lib/recomp";
import { WINDOW_MINUTES, dueWaterSlot, inQuietHours, inWindow, shouldRemind, toMinutes, usualCloseNudge } from "@/modules/notifications/timing";
import { supplementNutrients } from "@/lib/supplement-nutrients";
import { reminderWords } from "@/modules/motivation/pick";
import { VOICES, type Voice } from "@/modules/motivation/lines";

const DEFAULT_PREFS: Omit<NotificationPrefs, "user_id"> = {
  medicines: true,
  fitness: true,
  expiries: true,
  renewals: true,
  maintenance: true,
  child: true,
  digest: true,
  digest_ai: false,
  planner: true,
  body_habits: true,
  body_day: true,
  occasions: true,
  travel: true,
  water: false,
  water_target_ml: null,
  water_interval_min: 120,
  water_start: "08:00",
  water_end: "19:30",
  close_day: true,
  close_day_time: "21:00",
  partner_updates: true,
  daily_hour: 9,
  quiet_start: null,
  quiet_end: null,
};

/** Reminders from the body plan's day (the same schedule Body → Overview shows), around your meetings. */
/** The voice someone picked for motivation (straight talk until they choose). */
async function voiceOf(admin: SupabaseClient, userId: string): Promise<Voice> {
  const { data } = await admin.from("motivation").select("voice").eq("owner_id", userId).maybeSingle();
  const v = (data as { voice?: string } | null)?.voice;
  return (VOICES as readonly string[]).includes(v ?? "") ? (v as Voice) : "straight";
}

async function dayPlanReminders(
  admin: SupabaseClient, profile: Profile, today: string, time: string, tr: ReturnType<typeof makeT>,
  send: (kind: string, refKey: string, title: string, body: string, url: string) => Promise<void>,
) {
  const { data } = await admin.from("body_plans").select("*").eq("owner_id", profile.id).eq("active", true).maybeSingle();
  const plan = data as BodyPlan | null;
  if (!plan || today < plan.started_on) return;
  const tz = profile.timezone;
  const s = plan.setup;
  const day = planDayOn(plan, today);
  const w = day.workout;
  const mins = (t: string | undefined | null, fallback: number) => (t && /^\d{2}:\d{2}/.test(t) ? toMinutes(t) : fallback);
  const cal = await loadMeetings(admin, profile.id, tz, today).catch(() => ({ connected: false as const }));
  const busy = cal.connected ? busyBlocks(cal.meetings, today) : [];
  const gym = w.kind === "strength" && s.where.includes("gym") && !(s.closedDays ?? []).includes(dowOf(today));
  const steps = day.steps ? planStepsToday(plan, today) : 0;
  // Planned from the start of the day, so times don't drift as the day goes on.
  const items = daySchedule({
    busy, now: 0, wake: mins(s.wakeAt, 7 * 60), bed: mins(s.bedAt, 23 * 60), time: s.time,
    workout: w.kind !== "rest" && w.minutes ? { title: w.title, minutes: w.minutes, gym, walk: w.kind === "walk" } : null,
    gymHours: gym && s.gymOpen && s.gymClose ? { open: mins(s.gymOpen, 0), close: mins(s.gymClose, 1440) } : null,
    stepsTarget: steps,
    walksFrom: s.walkQuiet?.date === today ? s.walkQuiet.until : 0,
  });
  const now = toMinutes(time);
  if (!dueDayReminders({ items, now, window: WINDOW_MINUTES, trained: false, stepsDone: false }).length) return;
  const [{ data: wear }, { data: lifts }, { data: logs }] = await Promise.all([
    admin.from("wearable_daily").select("steps").eq("owner_id", profile.id).eq("day", today).maybeSingle(),
    admin.from("strength_sets").select("performed_on").eq("owner_id", profile.id).eq("performed_on", today).limit(1),
    admin.from("workout_logs").select("kind, duration_minutes, notes, external_id").eq("owner_id", profile.id).eq("performed_on", today).eq("status", "done"),
  ]);
  const done = (wear as { steps: number | null } | null)?.steps ?? 0;
  const trained = sessionDone(w, { lifted: Boolean(lifts?.length), logs: (logs ?? []) as DoneLog[] });
  // A walk day already walked has no session walk left to remind about.
  const left = trained && w.kind === "walk" ? items.filter((x) => x.title !== w.title) : items;
  const voice = await voiceOf(admin, profile.id);
  const words = (key: "remindWalk" | "remindWorkout") => reminderWords(key, voice, profile.language ?? "en", today);
  for (const r of dueDayReminders({ items: left, now, window: WINDOW_MINUTES, trained, stepsDone: Boolean(steps) && done >= steps })) {
    const url = r.kind === "workout" ? "/my-body/workout" : r.kind === "walk" ? "/my-body" : "/wearables";
    const [title, body] =
      r.kind === "walk" ? [`🚶 ${words("remindWalk")} · ${tr("Walk {n} min", { n: r.item.minutes })}`, steps ? tr("{n} steps to your target", { n: Math.max(0, steps - done).toLocaleString("en-IN") }) : tr("Part of today's plan.")]
      : r.kind === "workout" ? [`🏋️ ${tr("{title} at {at}", { title: tr(r.item.title), at: clock(r.at) })}`, words("remindWorkout")]
      : [`🌙 ${tr("Bed by {at}", { at: clock(r.at) })}`, tr("Wind down for 7 hours of sleep.")];
    await send("body_day", `day:${today}:${r.key}`, title, body, url);
  }
}

type Summary = { users: number; sent: number; digests: number; errors: number };

export async function runReminders(now = new Date()): Promise<Summary> {
  const admin = createAdminClient();
  const summary: Summary = { users: 0, sent: 0, digests: 0, errors: 0 };

  const { data: subs } = await admin.from("push_subscriptions").select("user_id");
  const userIds = [...new Set((subs ?? []).map((s: { user_id: string }) => s.user_id))];
  if (!userIds.length) return summary;

  const [{ data: profiles }, { data: prefRows }] = await Promise.all([
    admin.from("profiles").select("*").in("id", userIds),
    admin.from("notification_prefs").select("*").in("user_id", userIds),
  ]);
  const prefsBy = new Map((prefRows ?? []).map((p: NotificationPrefs) => [p.user_id, p]));
  const householdIds = [...new Set((profiles ?? []).map((p: Profile) => p.active_household_id).filter(Boolean))] as string[];
  const { data: modRows } = await admin.from("household_modules").select("household_id, module_key, enabled").in("household_id", householdIds);
  const enabled = (hid: string, key: string) => (modRows ?? []).some((m: { household_id: string; module_key: string; enabled: boolean }) => m.household_id === hid && m.module_key === key && m.enabled);

  for (const profile of (profiles ?? []) as Profile[]) {
    const hid = profile.active_household_id;
    if (!hid) continue;
    summary.users += 1;
    try {
      const sent = await remindUser(admin, profile, hid, { ...DEFAULT_PREFS, ...(prefsBy.get(profile.id) ?? {}) }, (k) => enabled(hid, k), now);
      summary.sent += sent.sent;
      summary.digests += sent.digests;
    } catch (err) {
      summary.errors += 1;
      console.error("reminders failed for user", profile.id, err);
      await logAppError({ source: "server", userId: profile.id, path: "cron/reminders", message: `reminders failed: ${err instanceof Error ? err.message : String(err)}` });
    }
  }
  return summary;
}

async function remindUser(
  admin: SupabaseClient,
  profile: Profile,
  hid: string,
  prefs: Omit<NotificationPrefs, "user_id">,
  on: (key: string) => boolean,
  now: Date,
) {
  const tz = profile.timezone;
  const today = localDate(now, tz);
  const time = localTime(now, tz);
  const quiet = inQuietHours(time, prefs.quiet_start, prefs.quiet_end);
  const result = { sent: 0, digests: 0 };
  // Notification text in the person's app language.
  const tr = makeT(isLang(profile.language) ? profile.language : "en");
  const send = async (kind: string, refKey: string, title: string, body: string, url: string, extra?: Pick<PushMessage, "actions" | "data">) => {
    if ((await notifyUser(admin, profile.id, { kind, refKey, title, body, url, ...extra })) === "sent") result.sent += 1;
  };

  // Medicine doses: always (even in quiet hours: they're time-critical).
  // A day closed with "Close my day": its evening nudges stop, and anything skipped on purpose isn't chased.
  const { data: closeRow } = await admin.from("day_closes").select("closed_at, skipped").eq("owner_id", profile.id).eq("day", today).maybeSingle();
  const closedToday = Boolean(closeRow?.closed_at);
  const skippedToday = new Set<string>((closeRow?.skipped as string[] | null) ?? []);

  if (prefs.medicines && on("medicines")) {
    const [{ data: meds }, { data: doses }] = await Promise.all([
      admin.from("medicines").select("*").eq("owner_id", profile.id).eq("active", true),
      admin.from("medicine_doses").select("medicine_id, scheduled_time").eq("owner_id", profile.id).eq("scheduled_date", today),
    ]);
    const due = ((meds ?? []) as Medicine[]).flatMap((m) =>
      isScheduledOn(m, today) ? timesOn(m, today).filter((t) => inWindow(time, toMinutes(t)) && !(doses ?? []).some((d: { medicine_id: string; scheduled_time: string | null }) => d.medicine_id === m.id && d.scheduled_time === t)).map((t) => ({ m, t })) : [],
    );
    for (const { m, t } of due.filter(({ m, t }) => !skippedToday.has(skipKey.dose(m.id, t)))) {
      await send("medicine", `med:${m.id}:${today}:${t}`, `💊 ${tr("Time for {name}", { name: m.name })}`, `${doseLabel(m, today)}${m.instructions ? ` · ${m.instructions}` : ""} (${t})`, "/medicines", { actions: [{ action: "dose-taken", title: tr("Taken") }], data: { medicineId: m.id, time: t, date: today } });
    }
    // One follow-up 30 minutes later if it still isn't logged.
    const late = ((meds ?? []) as Medicine[]).flatMap((m) =>
      isScheduledOn(m, today) ? timesOn(m, today).filter((t) => inWindow(time, toMinutes(t) + 30) && !(doses ?? []).some((d: { medicine_id: string; scheduled_time: string | null }) => d.medicine_id === m.id && d.scheduled_time === t)).map((t) => ({ m, t })) : [],
    );
    for (const { m, t } of late.filter(({ m, t }) => !skippedToday.has(skipKey.dose(m.id, t)))) {
      await send("medicine", `medlate:${m.id}:${today}:${t}`, `⏰ ${tr("Still to take: {name}", { name: m.name })}`, tr("It was due at {time}. Tap to log it.", { time: t }), "/medicines", { actions: [{ action: "dose-taken", title: tr("Taken") }], data: { medicineId: m.id, time: t, date: today } });
    }
  }

  if (quiet) return result;
  // Quiet mode (holiday, sick days): only medicines, above, still come through.
  const { count: paused, error: pauseErr } = await admin.from("quiet_periods").select("id", { count: "exact", head: true }).eq("owner_id", profile.id).lte("from_date", today).gte("until_date", today);
  if (!pauseErr && (paused ?? 0) > 0) return result;

  // Supplements: one nudge per time of day ("Morning supplements: D3, B12"), at the person's own times.
  if (prefs.medicines && on("supplements") && !closedToday) {
    const [{ data: sups }, { data: logs }] = await Promise.all([
      admin.from("supplements").select("*").eq("owner_id", profile.id).eq("active", true),
      admin.from("supplement_logs").select("supplement_id").eq("owner_id", profile.id).eq("log_date", today),
    ]);
    const times = timingTimes((profile as { supplement_times?: Record<string, string> | null }).supplement_times);
    const taken = new Set(((logs ?? []) as { supplement_id: string }[]).map((l) => l.supplement_id));
    const due = ((sups ?? []) as (Supplement & { created_at: string })[]).filter(
      (x) => !taken.has(x.id) && times[x.timing] && inWindow(time, toMinutes(times[x.timing]!)) && isDueOn(supplementRepeat(x, (iso) => localDate(iso, tz)), today),
    );
    for (const timing of [...new Set(due.map((x) => x.timing))]) {
      const names = due.filter((x) => x.timing === timing).map((x) => x.name);
      await send("supplement", `supp:${timing}:${today}`, `🌿 ${tr("{when} supplements", { when: tr(TIMING_LABEL[timing]) })}`, names.join(", "), "/medicines");
    }
  }

  // Fitness classes, N minutes before.
  if (prefs.fitness && on("fitness")) {
    const { data: classes } = await admin.from("fitness_classes").select("*").eq("owner_id", profile.id).eq("active", true).not("remind_minutes_before", "is", null);
    for (const c of (classes ?? []) as FitnessClass[]) {
      const startMin = toMinutes(c.start_time);
      const remindAt = startMin - (c.remind_minutes_before ?? 0);
      // If the reminder time falls on the previous day, check tomorrow's schedule.
      const classDay = remindAt < 0 ? addDays(today, 1) : today;
      if (!c.days_of_week.includes(dayOfWeek(classDay))) continue;
      if (inWindow(time, remindAt)) {
        await send("fitness", `fit:${c.id}:${classDay}`, `🏋️ ${tr("{name} at {time}", { name: c.name, time: c.start_time.slice(0, 5) })}`, `${c.duration_minutes} min${c.location ? ` · ${c.location}` : ""}`, "/fitness");
      }
    }
    // Weekly goals that are slipping: one nudge in the early evening, while there's still time to go.
    if (!closedToday && inWindow(time, GOAL_NUDGE_MINUTES)) {
      const ws = weekStartOf(today);
      const [{ data: goals }, { data: wlogs }, { data: lifts }] = await Promise.all([
        admin.from("fitness_goals").select("kind, times_per_week, min_minutes").eq("owner_id", profile.id).eq("active", true),
        admin.from("workout_logs").select("performed_on, kind, status, duration_minutes").eq("owner_id", profile.id).gte("performed_on", ws),
        admin.from("strength_sets").select("performed_on").eq("owner_id", profile.id).gte("performed_on", ws),
      ]);
      const weekLogs = withLiftDays((wlogs ?? []) as Pick<WorkoutLog, "performed_on" | "kind" | "status" | "duration_minutes">[], ((lifts ?? []) as { performed_on: string }[]).map((r) => r.performed_on));
      const nudge = goals?.length ? goalNudge(goals as FitnessGoal[], weekLogs, today, (k) => (k === "any" ? tr("Workouts") : tr(KIND_META[k as WorkoutKind]?.label ?? k))) : null;
      if (nudge) await send("fitness", `fitgoal:${today}`, nudge.title, nudge.body, "/fitness");
    }
  }

  // Water: at each slot between start and end, only if behind pace.
  if (prefs.water && !closedToday && !skippedToday.has(skipKey.water)) {
    const [{ data: drinks }, { data: goal }] = await Promise.all([
      admin.from("fluid_intake").select("volume_ml, occurred_at, drink").eq("owner_id", profile.id).gte("occurred_at", startOfLocalDayIso(today)),
      prefs.water_target_ml ? Promise.resolve({ data: null }) : admin.from("nutrition_goals").select("water_ml").eq("owner_id", profile.id).maybeSingle(),
    ]);
    const todays = ((drinks ?? []) as { volume_ml: number; occurred_at: string; drink: string }[]).filter((d) => localDate(d.occurred_at, tz) === today && d.drink !== "alcohol");
    const drunkMl = todays.reduce((a, d) => a + d.volume_ml, 0);
    const last = todays.reduce((a, d) => Math.max(a, new Date(d.occurred_at).getTime()), 0);
    const target = prefs.water_target_ml ?? (goal as { water_ml: number | null } | null)?.water_ml ?? 2000;
    const due = dueWaterSlot({
      now: time,
      start: prefs.water_start,
      end: prefs.water_end,
      interval: prefs.water_interval_min,
      target,
      drunkMl,
      minutesSinceLastDrink: last ? (now.getTime() - last) / 60000 : null,
    });
    if (due) {
      const behind = due.expected - drunkMl;
      if ((await notifyUser(admin, profile.id, {
        kind: "water",
        refKey: `water:${today}:${due.slot}`,
        title: `💧 ${tr("Time for a glass of water")}`,
        body: tr("{drunk} / {target} ml so far — about {more} ml to catch up.", { drunk: drunkMl, target, more: Math.max(150, Math.round(behind / 50) * 50) }),
        url: "/food?water=1",
        actions: [{ action: "water-250", title: tr("+250 ml") }],
      })) === "sent") result.sent += 1;
    }
  }

  // Meals: a nudge ~45 minutes after the time this person usually logs a meal, if it isn't logged yet today.
  if (prefs.close_day && on("food_diary") && !closedToday) {
    const { data: recent } = await admin.from("food_entries").select("eaten_at, meal").eq("owner_id", profile.id).gte("eaten_at", new Date(now.getTime() - 22 * 864e5).toISOString()).limit(800);
    const rows = (recent ?? []) as { eaten_at: string; meal: string }[];
    const usual = usualMealTimes(rows.filter((r) => localDate(r.eaten_at, tz) !== today).map((r) => ({ day: localDate(r.eaten_at, tz), meal: r.meal, minutes: toMinutes(localTime(r.eaten_at, tz)) })));
    for (const [meal, at] of Object.entries(usual) as ["breakfast" | "lunch" | "dinner", number][]) {
      if (!inWindow(time, at + 45)) continue;
      if (rows.some((r) => r.meal === meal && localDate(r.eaten_at, tz) === today)) continue;
      const label = tr(meal === "breakfast" ? "Breakfast" : meal === "lunch" ? "Lunch" : "Dinner");
      await send("meal", `meal:${meal}:${today}`, `🍛 ${tr("{meal} not logged yet", { meal: label })}`, tr("Say it or snap it: it takes a few seconds."), `/food?meal=${meal}`, { actions: [{ action: "say-it", title: tr("🎙 Say it") }] });
    }
  }

  // Evening "close your day": one nudge, only if goals are left; at your usual time if it has learned one.
  let closeAt = toMinutes(prefs.close_day_time.slice(0, 5));
  if (prefs.close_day && !closedToday && (prefs as { close_day_smart?: boolean }).close_day_smart !== false) {
    const { data: closes } = await admin.from("day_closes").select("closed_at").eq("owner_id", profile.id).not("closed_at", "is", null).gte("day", addDays(today, -21)).limit(40);
    closeAt = usualCloseNudge(((closes ?? []) as { closed_at: string }[]).map((c) => toMinutes(localTime(c.closed_at, tz)))) ?? closeAt;
  }
  if (prefs.close_day && !closedToday && inWindow(time, closeAt)) {
    const water = await waterSettings(admin, profile.id);
    const day = await loadDays(admin, profile.id, {
      tz,
      today,
      days: 1,
      enabled: { medicines: on("medicines"), food: on("food_diary"), checkin: on("checkin"), supplements: on("supplements") },
      waterTarget: water.target,
      supplementTimes: (profile as { supplement_times?: Record<string, string> | null }).supplement_times,
    });
    const left = day.today.rings.filter((r) => r.pct < 1).length;
    if (day.today.rings.length && left > 0) {
      await send("close_day", `close:${today}`, `🌙 ${left === 1 ? tr("1 thing left today") : tr("{n} things left today", { n: left })}`, tr("30 seconds to close your day."), "/close");
    }
  }

  // Daily digest of due things, at the person's chosen hour.
  const dailyNow = inWindow(time, prefs.daily_hour * 60, WINDOW_MINUTES);

  // Body habits: weigh in (Mon/Thu), a monthly progress photo, and protein by the evening.
  if (prefs.body_habits !== false && !quiet && on("body_recomp")) {
    if (dailyNow) {
      const [{ data: lastW }, { count: monthPhotos }, { count: anyPhotos }] = await Promise.all([
        admin.from("body_metrics").select("measured_at").eq("owner_id", profile.id).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
        admin.from("progress_photos").select("id", { count: "exact", head: true }).eq("owner_id", profile.id).gte("taken_on", `${today.slice(0, 7)}-01`),
        admin.from("progress_photos").select("id", { count: "exact", head: true }).eq("owner_id", profile.id),
      ]);
      const w = weighInNudge({ today, weekday: dayOfWeek(today), lastWeighIn: lastW ? localDate((lastW as { measured_at: string }).measured_at, tz) : null }, tr);
      if (w) await send("body", `weigh:${today}`, w.title, w.body, w.url);
      // Photos only for people who track their weight here (so we never nag someone who doesn't use Body).
      if (lastW) {
        const p = photoNudge({ today, photosThisMonth: monthPhotos ?? 0, everTaken: (anyPhotos ?? 0) > 0 }, tr);
        if (p) await send("body", `photo:${today}`, p.title, p.body, p.url);
      }
    }
    if (on("food_diary") && inWindow(time, toMinutes("18:30"), WINDOW_MINUTES)) {
      const [{ data: food }, { data: ng }, { data: lastW }] = await Promise.all([
        admin.from("food_entries").select("eaten_at, protein_g").eq("owner_id", profile.id).gte("eaten_at", startOfLocalDayIso(today)),
        admin.from("nutrition_goals").select("protein_g").eq("owner_id", profile.id).maybeSingle(),
        admin.from("body_metrics").select("weight_kg").eq("owner_id", profile.id).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const todays = ((food ?? []) as { eaten_at: string; protein_g: number | null }[]).filter((e) => localDate(e.eaten_at, tz) === today);
      const goal = (ng as { protein_g: number | null } | null)?.protein_g ?? ((lastW as { weight_kg: number } | null)?.weight_kg ? proteinTarget(Number((lastW as { weight_kg: number }).weight_kg)) : null);
      const extra = (await supplementNutrients(admin, profile.id, today, today, { supplements: on("supplements"), medicines: on("medicines") }))[today]?.protein_g ?? 0;
      const n = proteinNudge({ protein: extra + todays.reduce((a, e) => a + Number(e.protein_g ?? 0), 0), goal, mealsLogged: todays.length }, tr);
      if (n) n.body = reminderWords("remindProtein", await voiceOf(admin, profile.id), profile.language ?? "en", today);
      if (n) await send("body", `protein:${today}`, n.title, n.body, n.url);
    }
  }

  // The day's plan: a nudge at each planned walk, before the session and before bed.
  if (prefs.body_day !== false && !quiet && on("body_recomp")) await dayPlanReminders(admin, profile, today, time, tr, send);

  // Planner: steps due, a day to plan, chores due (at the daily hour), and a journal prompt in the evening.
  if (prefs.planner && !quiet) {
    if (dailyNow && on("goals")) {
      const [{ data: goals }, { data: openTasks }, { data: planned }] = await Promise.all([
        admin.from("goals").select("id, title").eq("household_id", hid).eq("status", "active").or(`scope.eq.household,owner_id.eq.${profile.id}`),
        admin.from("tasks").select("id").eq("owner_id", profile.id).is("done_at", null).is("parent_id", null).is("planned_date", null),
        admin.from("tasks").select("id").eq("owner_id", profile.id).eq("planned_date", today),
      ]);
      const titles = new Map(((goals ?? []) as { id: string; title: string }[]).map((g) => [g.id, g.title]));
      const { data: ms } = titles.size
        ? await admin.from("goal_milestones").select("goal_id, title, due_date, position").in("goal_id", [...titles.keys()]).is("done_at", null).not("due_date", "is", null).lte("due_date", today).order("position")
        : { data: [] };
      // Only the first open step of a goal is "next", as on the Plan screen.
      const seen = new Set<string>();
      const steps = ((ms ?? []) as { goal_id: string; title: string; due_date: string }[]).flatMap((m) => (seen.has(m.goal_id) ? [] : (seen.add(m.goal_id), [{ title: m.title, goal: titles.get(m.goal_id) ?? "", days: dayNum(m.due_date) - dayNum(today) }])));
      const n = morningNudge({ steps, openTasks: openTasks?.length ?? 0, plannedToday: planned?.length ?? 0 }, tr);
      if (n) await send("planner", `plan:${today}`, n.title, n.body, n.url);
    }
    // Sunday evening: the week in two minutes, and a plan for the next one.
    if (on("goals") && dayOfWeek(today) === 0 && inWindow(time, 19 * 60)) {
      await send("planner", `review:${today}`, `🗓️ ${tr("Your week in two minutes")}`, tr("See how it went and tick a plan for next week."), "/plan/review");
    }
    if (dailyNow && on("chores")) {
      const { data } = await admin.from("chores").select("name, next_due_on, assigned_to").eq("household_id", hid).is("archived_at", null).lte("next_due_on", today);
      const n = choresNudge(((data ?? []) as { name: string; next_due_on: string; assigned_to: string | null }[]).map((c) => ({ name: c.name, days: dayNum(c.next_due_on) - dayNum(today), assignedTo: c.assigned_to })), profile.id, tr);
      if (n) await send("chores", `chores:${today}`, n.title, n.body, n.url);
    }
    if (dailyNow && on("jars")) {
      const { data: jars } = await admin.from("jars").select("id, name, emoji, remind_day, remind_amount, currency").eq("household_id", hid).is("archived_at", null).not("remind_day", "is", null).or(`scope.eq.household,owner_id.eq.${profile.id}`);
      const list = (jars ?? []) as { id: string; name: string; emoji: string | null; remind_day: number; remind_amount: number | null; currency: string }[];
      const monthStart = `${today.slice(0, 7)}-01`;
      const { data: ins } = list.length ? await admin.from("jar_entries").select("jar_id, entry_date").in("jar_id", list.map((j) => j.id)).gt("amount", 0).gte("entry_date", monthStart) : { data: [] };
      for (const j of list) {
        const deposits = ((ins ?? []) as { jar_id: string; entry_date: string }[]).filter((e) => e.jar_id === j.id).map((e) => e.entry_date);
        const kind = jarReminder({ day: j.remind_day, today, deposits });
        if (!kind) continue;
        const amount = j.remind_amount ? ` · ${new Intl.NumberFormat("en", { style: "currency", currency: j.currency, maximumFractionDigits: 0 }).format(j.remind_amount)}` : "";
        await send("jars", `jarremind:${j.id}:${today.slice(0, 7)}:${kind}`, `${j.emoji ?? "🫙"} ${kind === "due" ? tr("Time to top up {name}", { name: j.name }) : tr("{name} is still waiting for this month", { name: j.name })}`, `${tr("Put something in, it only takes a moment.")}${amount}`, `/jars/${j.id}`);
      }
    }
    if (on("journal") && !closedToday && inWindow(time, toMinutes(prefs.close_day_time.slice(0, 5)) + 30)) {
      const { data } = await admin.from("journal_entries").select("id, body").eq("owner_id", profile.id).eq("entry_date", today).maybeSingle();
      const n = journalNudge(Boolean(data?.body?.trim()), tr);
      if (n) await send("journal", `journal:${today}`, n.title, n.body, n.url);
    }
  }

  // Dose changes: the day before a medicine's dose cycle moves to its next step (2 → 1 tablet, a break, back on).
  if (dailyNow && prefs.medicines && on("medicines")) {
    const { data: meds } = await admin.from("medicines").select("*").eq("owner_id", profile.id).eq("active", true).not("dose_steps", "is", null);
    for (const m of (meds ?? []) as Medicine[]) {
      const change = doseChangeTomorrow(m, today);
      if (!change) continue;
      const dose = doseLabel({ ...m, dose_steps: null, dose_amount: change.amount });
      await send(
        "medicine",
        `dosechange:${m.id}:${change.date}`,
        change.amount === 0 ? `💊 ${tr("{name}: break starts tomorrow", { name: m.name })}` : change.from === 0 ? `💊 ${tr("{name} starts again tomorrow", { name: m.name })}` : `💊 ${tr("{name} changes tomorrow", { name: m.name })}`,
        change.amount === 0 ? tr("Nothing to take from tomorrow for {n} days.", { n: change.days }) : tr("From tomorrow: {dose} per dose, for {n} days.", { dose, n: change.days }),
        "/medicines",
      );
    }
  }

  // Refills: one nudge (at the daily hour) when a medicine is down to ~5 days, again only after it's restocked and runs low again.
  if (dailyNow && prefs.medicines && on("medicines")) {
    const { data: meds } = await admin.from("medicines").select("*").eq("owner_id", profile.id).eq("active", true).not("stock_count", "is", null);
    for (const m of (meds ?? []) as Medicine[]) {
      if (m.end_date && m.end_date < today) continue;
      const r = refillInfo(m, today);
      if (!r?.low) continue;
      await send("refill", `refill:${m.id}:${m.stock_count}`, `💊 ${tr("Time to reorder {name}", { name: m.name })}`, r.daysLeft !== null ? tr("About {n} days left. Your refill list is in Medicines.", { n: r.daysLeft }) : tr("Running low. Your refill list is in Medicines."), "/medicines");
    }
  }

  // Lab re-checks: one nudge (at the daily hour) when an out-of-range test is due to be re-done.
  if (dailyNow && on("medical_records")) {
    const { data: labRows } = await admin.from("lab_results").select("id, marker, test_date, flag, value, value_text, unit, panel").eq("owner_id", profile.id).gte("test_date", addDays(today, -730)).limit(2000);
    for (const r of retestsDue((labRows ?? []) as LabResult[], today).filter((x) => x.status === "due")) {
      await send("lab_retest", `retest:${r.marker.toLowerCase()}:${r.lastDate}`, `🧪 ${tr("Time to re-check {marker}", { marker: r.marker })}`, tr("It was {value} on {date}. Book the test, or ask your doctor.", { value: r.value, date: r.lastDate }), "/medical/labs");
    }
  }

  // Planned tests: a week before, the day before (with the fasting note), on the day, and once when 3 days overdue.
  if (dailyNow && on("medical_records")) {
    const { data: tests } = await admin.from("planned_tests").select("*").eq("owner_id", profile.id).gte("due_on", addDays(today, -3)).lte("due_on", addDays(today, 7));
    for (const pt of (tests ?? []) as PlannedTest[]) {
      const r = testReminder(pt, today);
      if (!r) continue;
      const at = [pt.due_time, pt.place].filter(Boolean).join(" · ");
      const title =
        r.when === "week" ? `📅 ${tr("{title} in a week", { title: pt.title })}`
        : r.when === "tomorrow" ? `📅 ${tr("{title} tomorrow", { title: pt.title })}`
        : r.when === "today" ? `📅 ${tr("{title} today", { title: pt.title })}`
        : `📅 ${tr("{title} is overdue", { title: pt.title })}`;
      const body =
        r.when === "overdue" ? tr("Done it? Mark it done. Otherwise, reschedule it.")
        : r.when === "tomorrow" && pt.fasting ? `${tr("Fasting: nothing but water after dinner tonight (usually 10–12 hours).")}${at ? ` ${at}` : ""}`
        : r.when === "week" ? `${at || tr("Book it if you haven't yet.")}${pt.fasting ? ` · ${tr("needs fasting")}` : ""}`
        : at || tr("Carry your last report.");
      await send("lab_retest", r.key, title, body, "/medical/labs");
    }
  }

  // AI coach: once a plan's review date arrives, one nudge (at the daily hour) to see how it went.
  if (dailyNow && on("body_recomp")) {
    const { data: rep } = await admin.from("coach_reports").select("id, created_at, result").eq("owner_id", profile.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const review = (rep?.result as { plan?: { review_in_days?: number } } | undefined)?.plan?.review_in_days;
    if (rep && review && addDays(localDate(rep.created_at, tz), review) <= today) {
      await send("coach", `coach:${rep.id}`, `🧭 ${tr("Coach check-in")}`, tr("{n} days on your plan: see how it went and get the next one.", { n: review }), "/");
    }
  }
  if (dailyNow) {
    if (prefs.expiries && on("pantry")) {
      const { data } = await admin.from("pantry_items").select("name, expires_on").eq("household_id", hid).is("used_up_at", null).lte("expires_on", addDays(today, 1)).gte("expires_on", today);
      if (data?.length) {
        await send("pantry", `pantry:${hid}:${today}`, `⏳ ${tr("{n} item(s) expiring", { n: data.length })}`, data.map((p: { name: string }) => p.name).slice(0, 6).join(", "), "/pantry");
      }
    }
    if (prefs.renewals && on("documents")) {
      const { data } = await admin.from("documents").select("id, title, expires_on, remind_days_before, owner_id, scope").eq("household_id", hid).not("expires_on", "is", null);
      for (const d of (data ?? []) as { id: string; title: string; expires_on: string; remind_days_before: number; owner_id: string; scope: string }[]) {
        if (d.scope !== "household" && d.owner_id !== profile.id) continue;
        const left = daysUntil(d.expires_on, today)!;
        if (shouldRemind(left, d.remind_days_before)) {
          await send("document", `doc:${d.id}:${d.expires_on}:${left}`, left < 0 ? `🛂 ${tr("{title} has expired", { title: d.title })}` : `🛂 ${tr("{title} expires in {n} day(s)", { title: d.title, n: left })}`, tr("Expiry {date}. Start the renewal.", { date: d.expires_on }), "/documents");
        }
      }
    }
    if (prefs.renewals && on("subscriptions")) {
      const { data } = await admin.from("subscriptions").select("id, name, next_renewal_on, cost, currency").eq("household_id", hid).eq("active", true).not("next_renewal_on", "is", null);
      for (const s of (data ?? []) as { id: string; name: string; next_renewal_on: string; cost: number | null; currency: string }[]) {
        const left = daysUntil(s.next_renewal_on, today)!;
        if (left === 3 || left === 0) {
          await send("subscription", `sub:${s.id}:${s.next_renewal_on}:${left}`, `🔁 ${left === 0 ? tr("{name} renews today", { name: s.name }) : tr("{name} renews in 3 days", { name: s.name })}`, s.cost != null ? `${s.currency} ${s.cost}` : tr("Cancel it if you don't need it."), "/subscriptions");
        }
      }
    }
    if (prefs.maintenance && on("maintenance")) {
      const { data } = await admin.from("maintenance_tasks").select("id, title, next_due_on, remind_days_before").eq("household_id", hid).not("next_due_on", "is", null);
      for (const t of (data ?? []) as { id: string; title: string; next_due_on: string; remind_days_before: number }[]) {
        const left = daysUntil(t.next_due_on, today)!;
        if (left === t.remind_days_before || left === 0 || left === -1) {
          await send("maintenance", `maint:${t.id}:${t.next_due_on}:${left}`, `🛠️ ${left < 0 ? tr("{title} is overdue", { title: t.title }) : left === 0 ? tr("{title} is due today", { title: t.title }) : tr("{title} is due in {n} days", { title: t.title, n: left })}`, tr("Mark it done in Daybeat when it's finished."), "/maintenance");
        }
      }
    }
    if (prefs.child && on("child")) {
      const { data } = await admin.from("vaccinations").select("id, vaccine, due_on, dependent_id").eq("household_id", hid).is("given_on", null).not("due_on", "is", null);
      for (const v of (data ?? []) as { id: string; vaccine: string; due_on: string }[]) {
        const left = daysUntil(v.due_on, today)!;
        if (left === 7 || left === 1 || left === 0) {
          await send("vaccination", `vac:${v.id}:${left}`, `💉 ${left === 0 ? tr("{name} due today", { name: v.vaccine }) : left === 1 ? tr("{name} due tomorrow", { name: v.vaccine }) : tr("{name} due in a week", { name: v.vaccine })}`, tr("Book the paediatrician visit."), "/child/health");
        }
      }
    }
  }

  if (dailyNow && prefs.occasions && on("occasions")) {
    const { data } = await admin.from("occasions").select("*").eq("household_id", hid);
    for (const o of (data ?? []) as Occasion[]) {
      const next = nextOccurrence(o, today);
      if (!next) continue;
      const left = daysUntil(next, today)!;
      if (left === o.remind_days_before || left === 1 || left === 0) {
        await send("occasion", `occ:${o.id}:${next}:${left}`, left === 0 ? `🎉 ${tr("{title} is today", { title: o.title })}` : `🎁 ${tr("{title} in {n} day(s)", { title: o.title, n: left })}`, left === 0 ? tr("Don't forget to celebrate!") : tr("Check your gift ideas in Daybeat."), "/occasions");
      }
    }
  }
  if (dailyNow && prefs.travel && on("travel")) {
    const { data } = await admin.from("trips").select("id, title, start_date").eq("household_id", hid).neq("status", "done").not("start_date", "is", null);
    for (const t of (data ?? []) as { id: string; title: string; start_date: string }[]) {
      const left = daysUntil(t.start_date, today)!;
      if (left === 7 || left === 2) {
        const { count } = await admin.from("trip_packing").select("id", { count: "exact", head: true }).eq("trip_id", t.id).eq("packed", false);
        await send("travel", `trip:${t.id}:${left}`, `✈️ ${tr("{title} in {n} day(s)", { title: t.title, n: left })}`, count ? tr("{n} item(s) still to pack.", { n: count }) : tr("Time to start packing."), `/travel/${t.id}`);
      }
    }
  }

  // Weekly summary, Sunday 18:00 local. Built from the week's numbers (free) unless the person chose
  // "write it with AI": then it goes to Google's half-price batch mode and arrives a little later.
  const sundayNow = dayOfWeek(today) === 0 && inWindow(time, 18 * 60);
  const needSession = sundayNow || (await admin.from("ai_batches").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("status", "pending")).count || (new Date(`${today}T12:00:00Z`).getUTCDate() === 1 && inWindow(time, prefs.daily_hour * 60, WINDOW_MINUTES));
  const session = needSession ? await serviceSession(profile.id) : null;
  if (session && prefs.digest && sundayNow) {
    const ws = weekStart(today);
    const [{ data: existing }, { count: queued }] = await Promise.all([
      admin.from("digests").select("id").eq("user_id", profile.id).eq("week_start", ws).maybeSingle(),
      admin.from("ai_batches").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("feature", "weekly_digest").gte("created_at", new Date(now.getTime() - 20 * 3600_000).toISOString()),
    ]);
    if (!existing && !queued) {
      try {
        const wantsAi = Boolean((prefs as { digest_ai?: boolean }).digest_ai);
        const input = wantsAi ? await digestInputs(session, { ai: true }) : null;
        const queuedNow = input?.request ? await submitBatch(admin, session, "weekly_digest", input.request, { ws }, { usedHealth: input.usedHealth }).catch(() => false) : false;
        if (!queuedNow) {
          await generateDigest(session);
          result.digests += 1;
          await send("digest", `digest:${ws}`, `📬 ${tr("Your weekly summary is ready")}`, tr("Wins, things to watch and what's coming up."), "/digest/wrap");
        }
      } catch (err) {
        console.warn("digest failed", profile.id, (err as Error).message);
      }
    }
  }

  // Once a month (the 1st, at the daily hour), the household creator's run checks the watchlist's series for new seasons, in batch mode.
  if (session && new Date(`${today}T12:00:00Z`).getUTCDate() === 1 && inWindow(time, prefs.daily_hour * 60, WINDOW_MINUTES) && session.household.created_by === profile.id && on("watchlist")) {
    const { count: recent } = await admin.from("ai_batches").select("id", { count: "exact", head: true }).eq("household_id", hid).eq("feature", "watch_seasons").gte("created_at", new Date(now.getTime() - 20 * 864e5).toISOString());
    const shows = recent ? [] : await seasonShows(admin, hid);
    if (shows.length) {
      await submitBatch(admin, session, "watch_seasons", { contents: seasonPrompt(shows), config: { temperature: 0.1, tools: [{ googleSearch: {} }], responseMimeType: "application/json", responseJsonSchema: toGeminiSchema(seasonCheckSchema) } }, { shows }).catch((e) => console.warn("season batch failed", (e as Error).message));
    }
  }

  // Batch jobs that have finished since the last run.
  if (session) {
    const notices = await collectBatches(admin, session, {
      weekly_digest: {
        onDone: async ({ text }, p) => {
          await saveDigest(profile.id, String(p.ws), text);
          result.digests += 1;
          return { kind: "digest", refKey: `digest:${p.ws}`, title: `📬 ${tr("Your weekly summary is ready")}`, body: tr("Wins, things to watch and what's coming up."), url: "/digest/wrap" };
        },
        onFail: async (p) => {
          await generateDigest(session);
          return { kind: "digest", refKey: `digest:${p.ws}`, title: `📬 ${tr("Your weekly summary is ready")}`, body: tr("Wins, things to watch and what's coming up."), url: "/digest/wrap" };
        },
      },
      watch_seasons: {
        onDone: async ({ text }, p) => {
          let parsed;
          try {
            parsed = seasonCheckSchema.safeParse(JSON.parse(text.replace(/^```(json)?|```$/g, "")));
          } catch {
            return null;
          }
          if (!parsed.success) return null;
          const shows = (p.shows ?? []) as SeasonShow[];
          const fresh = await applySeasons(admin, hid, shows, parsed.data);
          return fresh ? { kind: "watchlist", refKey: `seasons:${today}`, title: `🆕 ${fresh === 1 ? tr("A show you watch has a new season") : tr("{n} shows you watch have new seasons", { n: fresh })}`, body: tr("See them on the watchlist."), url: "/watchlist" } : null;
        },
        onFail: async () => null,
      },
    });
    for (const n of notices) await send(n.kind, n.refKey, n.title, n.body, n.url);
  }
  return result;
}
