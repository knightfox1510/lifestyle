import "server-only";

import { supplementNutrientsByDay } from "@/lib/supplement-nutrients";
import { sessionDone } from "@/modules/recomp/done";
import { clock, mealOver } from "@/modules/recomp/schedule";
import { toLogged } from "@/modules/fitness/log";
import type { AppSession } from "@/lib/session";
import { addDays, lastNDays, localDate, localTime, startOfLocalDayIso, todayIn } from "@/lib/dates";
import { normalBand, readiness, readinessReasons, type ReadinessReason } from "@/modules/body/recomp";
import { loadPlan, planMealsOn, planStepsToday, type BodyPlan, planDayOn } from "@/lib/recomp";
import { type PlanDay } from "@/modules/recomp/plan";
import { waterSettings } from "@/lib/today";
import { nextUp, type NextUp } from "@/modules/body/next-up";

type Wear = { day: string; steps: number | null; sleep_minutes: number | null; deep_sleep_minutes: number | null; hrv_ms: number | null; resting_hr: number | null; active_minutes: number | null; calories_burned: number | null; nap_minutes?: number | null; nap_at?: string | null };
type Food = { eaten_at: string; meal: string; description: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null };
type Metric = { measured_at: string; weight_kg: number | null; body_fat_pct: number | null; waist_cm: number | null };

/** A 14-day line with the usual band, as SVG points in a 120×30 box. */
export type Spark = { pts: string; bandY: number; bandH: number } | null;
export type PanelRow = { key: string; label: string; value: string; vs: string; tone: "ok" | "good" | "bad"; href: string; spark: Spark };

function spark(values: (number | null)[], band: { low: number; high: number } | null): Spark {
  const v = values.filter((x): x is number => x !== null);
  if (v.length < 3) return null;
  const lo = Math.min(...v, band?.low ?? Infinity), hi = Math.max(...v, band?.high ?? -Infinity);
  const span = hi - lo || 1;
  const y = (n: number) => Math.round((27 - ((n - lo) / span) * 24) * 10) / 10;
  const step = 120 / Math.max(1, values.length - 1);
  const pts = values.map((n, i) => (n === null ? null : `${Math.round(i * step)},${y(n)}`)).filter(Boolean).join(" ");
  return { pts, bandY: band ? y(band.high) : 0, bandH: band ? Math.max(2, y(band.low) - y(band.high)) : 0 };
}

/** Everything the Body screen shows, your own, in one go. `date` shows an earlier day as it was. */
export async function loadBodyScreen(session: AppSession, date?: string) {
  const me = session.userId;
  const tz = session.profile.timezone;
  const now = todayIn(tz);
  const past = Boolean(date && date < now);
  /** The day being shown (called today below: it is, unless you picked an earlier one). */
  const today = past ? date! : now;
  /** Nothing after the day shown. */
  const end = startOfLocalDayIso(addDays(today, 1));
  const on = (m: string) => session.isModuleEnabled(m) && session.isShown(m);
  const none = Promise.resolve({ data: null });
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const [wear, food, goals, metrics, water, workouts, lifts, plan, waterTarget] = await Promise.all([
    on("wearables") ? session.supabase.from("wearable_daily").select("*").eq("owner_id", me).gte("day", addDays(today, -70)).lte("day", today).order("day") : none,
    on("food_diary") ? session.supabase.from("food_entries").select("eaten_at, meal, description, calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(addDays(today, -13))).lt("eaten_at", end).limit(3000) : none,
    on("food_diary") ? session.supabase.from("nutrition_goals").select("calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", me).maybeSingle() : none,
    on("body_recomp") ? session.supabase.from("body_metrics").select("measured_at, weight_kg, body_fat_pct, waist_cm").eq("owner_id", me).gte("measured_at", startOfLocalDayIso(addDays(today, -60))).lt("measured_at", end).order("measured_at") : none,
    session.supabase.from("fluid_intake").select("volume_ml, occurred_at").eq("owner_id", me).gte("occurred_at", startOfLocalDayIso(today)).lt("occurred_at", end).limit(500),
    on("fitness") ? session.supabase.from("workout_logs").select("id, performed_on, title, kind, status, duration_minutes, notes, external_id, started_at, created_at, treadmill").eq("owner_id", me).gte("performed_on", monday).lte("performed_on", today) : none,
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on, exercise, weight_kg, reps, created_at").eq("owner_id", me).gte("performed_on", monday).lte("performed_on", today).order("created_at") : none,
    on("body_recomp") ? loadPlan(session, me).then((p) => (p && past && today < p.started_on ? null : p)) : Promise.resolve(null as BodyPlan | null),
    waterSettings(session.supabase, me),
  ]);
  // When the phone last sent its numbers: steps and calories are only as new as that.
  const { data: sync } = !past && on("wearables") ? await session.supabase.from("health_connect_syncs").select("last_run_at, via").eq("user_id", me).maybeSingle() : { data: null };
  const synced = sync?.via === "app" && sync.last_run_at ? (sync.last_run_at as string) : null;
  const rows = (wear.data ?? []) as Wear[];
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const last = rows.at(-1);
  const fresh = last && last.day >= addDays(today, -1) ? last : null;
  const r = fresh ? readiness(rows, today) : null;
  const before = rows.filter((x) => x.day < (fresh?.day ?? today)).slice(-60);
  const band = (k: keyof Wear) => normalBand(before.map((x) => x[k] as number | null));
  const days14 = lastNDays(today, 14);
  const todayRow = byDay.get(today);

  // Food: today's entries and the last 14 days' totals.
  const entries = ((food.data ?? []) as Food[]).map((e) => ({ ...e, day: localDate(e.eaten_at, tz) }));
  const todays = entries.filter((e) => e.day === today);
  const sum = (xs: typeof entries, k: keyof Food) => Math.round(xs.reduce((a, e) => a + Number(e[k] ?? 0), 0));
  // Protein and calories in supplements you ticked (whey) count, as in the Food diary.
  const supp = on("food_diary") ? (await supplementNutrientsByDay(session, me, today, today))[today] ?? {} : {};
  const eaten = { kcal: sum(todays, "calories") + Math.round(supp.calories ?? 0), protein: Math.round(sum(todays, "protein_g") + (supp.protein_g ?? 0)), carbs: sum(todays, "carbs_g"), fat: sum(todays, "fat_g"), fiber: sum(todays, "fiber_g") };
  const g = goals.data as { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null } | null;

  // The plan's day (after any mode), or your own targets.
  const mode = plan?.day_modes?.[today] ?? null;
  const day: { kcal: number; protein: number; workout: PlanDay } | null = plan ? planDayOn(plan, today, mode) : null;
  const target = { kcal: day?.kcal ?? g?.calories ?? null, protein: day?.protein ?? g?.protein_g ?? null, carbs: g?.carbs_g ?? null, fat: g?.fat_g ?? null, fiber: g?.fiber_g ?? null, steps: plan ? planStepsToday(plan, today) : session.profile.steps_target ?? null, waterMl: waterTarget.target };
  const waterMl = ((water.data ?? []) as { volume_ml: number }[]).reduce((a, w) => a + Number(w.volume_ml ?? 0), 0);

  // Workouts this week; today's done?
  const logs = (workouts.data ?? []) as { performed_on: string; title: string; kind: string; status: string; duration_minutes: number | null; notes: string | null; external_id: string | null; id: string; started_at: string | null; created_at: string; treadmill: import("@/modules/fitness/treadmill").Treadmill | null }[];
  // Walks count toward steps, never as the day's session (a band-synced walk isn't your gym workout).
  const trained = logs.filter((l) => l.status === "done" && l.kind !== "walk");
  const liftDays = new Set(((lifts.data ?? []) as { performed_on: string }[]).map((x) => x.performed_on));
  const weekSessions = new Set([...trained.map((l) => l.performed_on), ...liftDays]).size;
  const planSessions = plan ? plan.week.filter((d) => d.kind === "strength" || d.kind === "activity").length : null;
  const w = day?.workout ?? null;
  const hard = Boolean(w && (w.kind === "strength" || w.kind === "activity"));
  const doneToday = sessionDone(w, { lifted: liftDays.has(today), logs: logs.filter((l) => l.performed_on === today && l.status === "done") });

  // Body composition.
  const ms = ((metrics.data ?? []) as Metric[]).map((m) => ({ ...m, day: localDate(m.measured_at, tz) }));
  const lastOf = (k: "weight_kg" | "body_fat_pct" | "waist_cm") => [...ms].reverse().find((m) => m[k] != null);
  const weight = lastOf("weight_kg");
  const weekAgo = weight ? [...ms].reverse().find((m) => m.weight_kg != null && m.day <= addDays(weight.day, -6)) : undefined;
  const monthAgo = (k: "body_fat_pct" | "waist_cm") => { const l = lastOf(k); return l ? ms.find((m) => m[k] != null && m.day >= addDays(l.day, -30)) : undefined; };
  const wSeries = days14.map((d) => { const m = [...ms].reverse().find((x) => x.day === d && x.weight_kg != null); return m ? Number(m.weight_kg) : null; });

  const hourNow = (() => { const [h, m] = localTime(new Date(), tz).split(":").map(Number); return h + m / 60; })();
  const meals = plan ? planMealsOn(plan, today, todays.reduce<Record<string, { kcal: number; protein: number }>>((a, e) => {
    if (e.meal === "other") return a;
    const c = a[e.meal] ?? { kcal: 0, protein: 0 };
    a[e.meal] = { kcal: c.kcal + Number(e.calories ?? 0), protein: c.protein + Number(e.protein_g ?? 0) };
    return a;
  }, {}) as never) : null;
  const nextMeal = meals?.slots.find((s) => s.state === "planned" && s.meal && !mealOver(s.slot, hourNow * 60));

  const next: NextUp[] = nextUp({
    hour: hourNow,
    readiness: r?.score ?? null,
    session: w && hard && !doneToday && mode !== "unwell" ? { title: w.title, minutes: w.minutes, hard } : null,
    stepsLeft: target.steps && todayRow?.steps != null ? Math.max(0, target.steps - todayRow.steps) : target.steps && on("wearables") ? target.steps : null,
    proteinLeft: target.protein && on("food_diary") ? Math.max(0, target.protein - eaten.protein) : null,
    waterLeftMl: Math.max(0, target.waterMl - waterMl),
    nextMeal: nextMeal ? { slot: nextMeal.slot, name: nextMeal.meal!.name } : null,
    sleptMin: fresh?.sleep_minutes ?? null,
  });

  // Things already done today that the day's plan shows at their own time (meals are added from the diary).
  const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const logged: { at: number; title: string; vars?: Record<string, string | number>; workout?: boolean }[] = [];
  const todayLog = logs.filter((l) => l.performed_on === today && l.status === "done").map((l) => toLogged(l, tz)).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  for (const w of todayLog) if (w.time) logged.push({ at: minutesOf(w.time), title: w.minutes ? "{x} · {n} min" : "{x}", vars: { x: w.title, n: w.minutes ?? 0 }, workout: true });
  if (todayRow?.nap_minutes) logged.push({ at: minutesOf(todayRow.nap_at ?? "14:00"), title: "Nap {d}", vars: { d: `${todayRow.nap_minutes} min` } });
  // Sets with no finished gym session: the lifting shows at the time the sets were logged (not if logged on a later day).
  const liftOnly = liftDays.has(today) && !todayLog.some((w) => w.kind === "gym");
  const setTimes = liftOnly ? ((lifts.data ?? []) as { performed_on: string; created_at: string }[]).filter((x) => x.performed_on === today && localDate(x.created_at, tz) === today).map((x) => minutesOf(localTime(x.created_at, tz))) : [];
  const lifting = setTimes.length ? { at: Math.min(...setTimes), minutes: Math.max(...setTimes) - Math.min(...setTimes) } : null;
  if (lifting) logged.push({ at: lifting.at, title: lifting.minutes >= 5 ? "Lifting · {n} min" : "Lifting", vars: { n: lifting.minutes }, workout: true });
  if (weight && weight.day === today) logged.push({ at: minutesOf(localTime(weight.measured_at, tz)), title: "Weighed {kg} kg", vars: { kg: Number(weight.weight_kg) } });
  const mealNames = Object.fromEntries((meals?.slots ?? []).filter((s) => s.state === "planned" && s.meal).map((s) => [s.slot, s.meal!.name])) as Record<string, string>;

  // The panel: every number against your usual.
  const hm = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);
  const vsBand = (v: number | null | undefined, b: { low: number; high: number } | null, higherBetter: boolean, unit = ""): Pick<PanelRow, "vs" | "tone"> => {
    if (v == null || !b) return { vs: "–", tone: "ok" };
    if (v > b.high) return { vs: `${Math.round(v - b.high)}${unit} above usual`, tone: higherBetter ? "good" : "bad" };
    if (v < b.low) return { vs: `${Math.round(b.low - v)}${unit} below usual`, tone: higherBetter ? "bad" : "good" };
    return { vs: "about usual", tone: "ok" };
  };
  const series = (k: keyof Wear) => days14.map((d) => (byDay.get(d)?.[k] as number | null | undefined) ?? null);
  const groups: { title: string; note: string; rows: PanelRow[] }[] = [];
  if (on("wearables") && rows.length) {
    groups.push({ title: "Recovery", note: past ? "the night before" : "last night", rows: [
      { key: "sleep", label: "Sleep", value: fresh?.sleep_minutes != null ? hm(fresh.sleep_minutes) : "–", ...(fresh?.sleep_minutes != null ? (fresh.sleep_minutes >= 420 ? { vs: "7 h or more", tone: "good" as const } : { vs: `${420 - fresh.sleep_minutes} min short of 7 h`, tone: (fresh.sleep_minutes < 390 ? "bad" : "ok") as PanelRow["tone"] }) : { vs: "–", tone: "ok" as const }), href: "/wearables", spark: spark(series("sleep_minutes"), band("sleep_minutes")) },
      { key: "deep", label: "Deep sleep", value: fresh?.deep_sleep_minutes != null ? hm(fresh.deep_sleep_minutes) : "–", ...vsBand(fresh?.deep_sleep_minutes, band("deep_sleep_minutes"), true, " min"), href: "/wearables", spark: spark(series("deep_sleep_minutes"), band("deep_sleep_minutes")) },
      { key: "hrv", label: "HRV", value: fresh?.hrv_ms != null ? `${fresh.hrv_ms} ms` : "–", ...vsBand(fresh?.hrv_ms, band("hrv_ms"), true), href: "/wearables", spark: spark(series("hrv_ms"), band("hrv_ms")) },
      { key: "rhr", label: "Resting HR", value: fresh?.resting_hr != null ? `${fresh.resting_hr} bpm` : "–", ...vsBand(fresh?.resting_hr, band("resting_hr"), false), href: "/wearables", spark: spark(series("resting_hr"), band("resting_hr")) },
    ] });
  }
  const activity: PanelRow[] = [];
  if (on("wearables")) {
    activity.push({ key: "active", label: "Active", value: todayRow?.active_minutes != null ? `${todayRow.active_minutes} min` : "–", ...vsBand(todayRow?.active_minutes, band("active_minutes"), true, " min"), href: "/wearables", spark: spark(series("active_minutes"), band("active_minutes")) });
    activity.push({ key: "burn", label: "Burned", value: todayRow?.calories_burned != null ? todayRow.calories_burned.toLocaleString("en-IN") : "–", vs: past ? "kcal" : "kcal so far", tone: "ok", href: "/wearables", spark: spark(series("calories_burned"), band("calories_burned")) });
  }
  // Past the plan's number, "5 of 3" reads like a mistake: say what was done and what the goal was.
  const over = Boolean(planSessions && weekSessions > planSessions);
  const when = past ? "that week" : doneToday ? "done today" : w && hard ? `${w.title} today` : "this week";
  if (on("fitness")) activity.push({ key: "workouts", label: "Workouts", value: planSessions && !over ? `${weekSessions} of ${planSessions}` : over ? `${weekSessions} done` : String(weekSessions), vs: over ? `goal ${planSessions} · ${when}` : when, tone: doneToday ? "good" : "ok", href: "/fitness", spark: null });
  const syncedAt = synced ? (localDate(synced, tz) === today ? clock(minutesOf(localTime(synced, tz))) : new Date(synced).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: tz })) : null;
  if (activity.length) groups.push({ title: "Activity", note: past ? "" : syncedAt ? `phone synced ${syncedAt}` : "today so far", rows: activity });
  if (on("food_diary")) {
    groups.push({ title: "Fuel", note: target.kcal ? `target ${target.kcal.toLocaleString("en-IN")} kcal · ${target.protein ?? "–"} g` : past ? "" : "today", rows: [
      { key: "water", label: "Water", value: `${(waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} L`, vs: `of ${(target.waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} L`, tone: waterMl >= target.waterMl ? "good" : "ok", href: "/food", spark: null },
    ] });
  }
  if (on("body_recomp") && weight) {
    const fat = lastOf("body_fat_pct"), waist = lastOf("waist_cm"), fat0 = monthAgo("body_fat_pct"), waist0 = monthAgo("waist_cm");
    const delta = (a: number, b: number, unit: string, days: string) => `${a - b > 0 ? "+" : a - b < 0 ? "−" : "±"}${Math.abs(Math.round((a - b) * 10) / 10)}${unit} ${days}`;
    groups.push({ title: "Body", note: "", rows: [
      { key: "weight", label: "Weight", value: `${Number(weight.weight_kg)} kg`, vs: weekAgo ? delta(Number(weight.weight_kg), Number(weekAgo.weight_kg), " kg", past ? "that week" : "this week") : "–", tone: "ok", href: "/body", spark: spark(wSeries, null) },
      ...(fat ? [{ key: "fat", label: "Body fat", value: `${Number(fat.body_fat_pct)}%`, vs: fat0 && fat0 !== fat ? delta(Number(fat.body_fat_pct), Number(fat0.body_fat_pct), " pts", "in 30 days") : "–", tone: "ok" as const, href: "/body", spark: null }] : []),
      ...(waist ? [{ key: "waist", label: "Waist", value: `${Number(waist.waist_cm)} cm`, vs: waist0 && waist0 !== waist ? delta(Number(waist.waist_cm), Number(waist0.waist_cm), " cm", "in 30 days") : "–", tone: "ok" as const, href: "/body", spark: null }] : []),
    ] });
  }

  // For an earlier day: what you ate and lifted, line by line.
  const eatenList = todays.slice().sort((a, b) => a.eaten_at.localeCompare(b.eaten_at)).map((e) => ({ time: localTime(e.eaten_at, tz), name: e.description, kcal: Math.round(Number(e.calories ?? 0)), protein: Math.round(Number(e.protein_g ?? 0)) }));
  const liftedSets = new Map<string, string[]>();
  for (const x of (lifts.data ?? []) as { performed_on: string; exercise: string; weight_kg: number | null; reps: number | null }[]) {
    if (x.performed_on !== today) continue;
    liftedSets.set(x.exercise, [...(liftedSets.get(x.exercise) ?? []), x.weight_kg ? `${Number(x.weight_kg)} kg × ${x.reps ?? "–"}` : `× ${x.reps ?? "–"}`]);
  }

  return {
    past, now, eatenList, liftedList: [...liftedSets].map(([exercise, sets]) => ({ exercise, sets })),
    today, plan, mode, fresh,
    ready: r ? { score: r.score, reason: readinessReasons(r)[0] ?? null as ReadinessReason | null } : null,
    steps: { value: todayRow?.steps ?? null, target: target.steps },
    sleep: fresh?.sleep_minutes ?? null,
    /** When the phone last synced (a time, or a date if not today), and whether that's over an hour ago. */
    sync: syncedAt ? { at: syncedAt, old: Date.now() - Date.parse(synced!) > 60 * 60000 } : null,
    lifting,
    /** Last night's row hasn't arrived yet: sleep and readiness are from the night before. */
    stale: Boolean(fresh && fresh.day < today),
    eaten, target, burned: todayRow?.calories_burned ?? null, waterMl,
    session: w, hard, doneToday,
    /** When each meal was first logged today (minutes from midnight), for the day's schedule. */
    mealsAt: todays.reduce<Partial<Record<"breakfast" | "lunch" | "snack" | "dinner", number>>>((a, e) => {
      if (e.meal === "other") return a;
      const [hh, mm] = localTime(e.eaten_at, tz).split(":").map(Number);
      const m = hh * 60 + mm;
      const k = e.meal as "breakfast" | "lunch" | "snack" | "dinner";
      a[k] = Math.min(a[k] ?? 1440, m);
      return a;
    }, {}),
    next, logged, mealNames, groups,
    workouts: todayLog,
    liftedOnly: liftOnly,
    on: { food: on("food_diary"), wear: on("wearables"), body: on("body_recomp"), fit: on("fitness") },
  };
}
