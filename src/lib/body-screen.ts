import "server-only";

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
export type TimelineItem = { at: string; sort: number; title: string; detail: string | null; state: "done" | "now" | "later" };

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

/** Everything the Body screen shows, your own, in one go. */
export async function loadBodyScreen(session: AppSession) {
  const me = session.userId;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const on = (m: string) => session.isModuleEnabled(m) && session.isShown(m);
  const none = Promise.resolve({ data: null });
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const [wear, food, goals, metrics, water, workouts, lifts, plan, waterTarget] = await Promise.all([
    on("wearables") ? session.supabase.from("wearable_daily").select("*").eq("owner_id", me).gte("day", addDays(today, -70)).order("day") : none,
    on("food_diary") ? session.supabase.from("food_entries").select("eaten_at, meal, description, calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", me).gte("eaten_at", startOfLocalDayIso(addDays(today, -13))).limit(3000) : none,
    on("food_diary") ? session.supabase.from("nutrition_goals").select("calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", me).maybeSingle() : none,
    on("body_recomp") ? session.supabase.from("body_metrics").select("measured_at, weight_kg, body_fat_pct, waist_cm").eq("owner_id", me).gte("measured_at", startOfLocalDayIso(addDays(today, -60))).order("measured_at") : none,
    session.supabase.from("fluid_intake").select("volume_ml, occurred_at").eq("owner_id", me).gte("occurred_at", startOfLocalDayIso(today)).limit(500),
    on("fitness") ? session.supabase.from("workout_logs").select("performed_on, title, kind, status, duration_minutes").eq("owner_id", me).gte("performed_on", monday) : none,
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", monday) : none,
    on("body_recomp") ? loadPlan(session, me) : Promise.resolve(null as BodyPlan | null),
    waterSettings(session.supabase, me),
  ]);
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
  const eaten = { kcal: sum(todays, "calories"), protein: sum(todays, "protein_g"), carbs: sum(todays, "carbs_g"), fat: sum(todays, "fat_g"), fiber: sum(todays, "fiber_g") };
  const kcalByDay = days14.map((d) => { const xs = entries.filter((e) => e.day === d); return xs.length ? sum(xs, "calories") : null; });
  const proteinByDay = days14.map((d) => { const xs = entries.filter((e) => e.day === d); return xs.length ? sum(xs, "protein_g") : null; });
  const g = goals.data as { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null } | null;

  // The plan's day (after any mode), or your own targets.
  const mode = plan?.day_modes?.[today] ?? null;
  const day: { kcal: number; protein: number; workout: PlanDay } | null = plan ? planDayOn(plan, today, mode) : null;
  const target = { kcal: day?.kcal ?? g?.calories ?? null, protein: day?.protein ?? g?.protein_g ?? null, carbs: g?.carbs_g ?? null, fat: g?.fat_g ?? null, fiber: g?.fiber_g ?? null, steps: plan ? planStepsToday(plan, today) : session.profile.steps_target ?? null, waterMl: waterTarget.target };
  const waterMl = ((water.data ?? []) as { volume_ml: number }[]).reduce((a, w) => a + Number(w.volume_ml ?? 0), 0);

  // Workouts this week; today's done?
  const logs = (workouts.data ?? []) as { performed_on: string; title: string; kind: string; status: string; duration_minutes: number | null }[];
  // Walks count toward steps, never as the day's session (a band-synced walk isn't your gym workout).
  const trained = logs.filter((l) => l.status === "done" && l.kind !== "walk");
  const liftDays = new Set(((lifts.data ?? []) as { performed_on: string }[]).map((x) => x.performed_on));
  const weekSessions = new Set([...trained.map((l) => l.performed_on), ...liftDays]).size;
  const planSessions = plan ? plan.week.filter((d) => d.kind === "strength" || d.kind === "activity").length : null;
  const w = day?.workout ?? null;
  const hard = Boolean(w && (w.kind === "strength" || w.kind === "activity"));
  // A strength session is done by lifting or a gym workout; anything else but a walk does for an activity day.
  const doneToday = liftDays.has(today) || trained.some((l) => l.performed_on === today && (w?.kind !== "strength" || l.kind === "gym"));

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
  const nextMeal = meals?.slots.find((s) => s.state === "planned" && s.meal);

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

  // The body's day: what happened, then what's left.
  const SLOT_AT: Record<string, number> = { breakfast: 8, lunch: 13, snack: 17, dinner: 20 };
  const timeline: TimelineItem[] = [];
  if (fresh?.sleep_minutes) timeline.push({ at: "Last night", sort: 0, title: `Slept ${Math.floor(fresh.sleep_minutes / 60)}h ${fresh.sleep_minutes % 60}m${fresh.deep_sleep_minutes ? ` · deep ${fresh.deep_sleep_minutes}m` : ""}`, detail: fresh.sleep_minutes >= 420 ? "7 hours or more" : `${420 - fresh.sleep_minutes} min short of 7 h`, state: "done" });
  for (const slot of ["breakfast", "lunch", "snack", "dinner", "other"]) {
    const xs = todays.filter((e) => e.meal === slot).sort((a, b) => a.eaten_at.localeCompare(b.eaten_at));
    if (!xs.length) continue;
    const t = localTime(xs[0].eaten_at, tz);
    const [h, m] = t.split(":").map(Number);
    timeline.push({ at: t, sort: h + m / 60, title: `${slot[0].toUpperCase()}${slot.slice(1)} · ${sum(xs, "calories")} kcal · ${sum(xs, "protein_g")} g protein`, detail: xs.map((e) => e.description).join(", ").slice(0, 90), state: "done" });
  }
  if (todayRow?.nap_minutes) {
    const [h, m] = (todayRow.nap_at ?? "14:00").split(":").map(Number);
    timeline.push({ at: todayRow.nap_at?.slice(0, 5) ?? "Today", sort: h + m / 60, title: `Nap · ${todayRow.nap_minutes} min`, detail: null, state: "done" });
  }
  if (weight && weight.day === today) { const t = localTime(weight.measured_at, tz); const [h, m] = t.split(":").map(Number); timeline.push({ at: t, sort: h + m / 60, title: `Weighed in · ${Number(weight.weight_kg)} kg`, detail: null, state: "done" }); }
  if (doneToday) timeline.push({ at: "Today", sort: hourNow - 0.01, title: "Workout done", detail: (() => {
    // "Walk × 9, Yoga": the same workout logged again shows once, with a count.
    const n = new Map<string, number>();
    for (const l of logs.filter((x) => x.performed_on === today && x.status === "done")) n.set(l.title, (n.get(l.title) ?? 0) + 1);
    return [...n].map(([k, c]) => (c > 1 ? `${k} × ${c}` : k)).join(", ") || "Lifts logged";
  })(), state: "done" });
  if (todayRow?.steps != null || target.steps) timeline.push({ at: "Now", sort: hourNow, title: `Steps ${(todayRow?.steps ?? 0).toLocaleString("en-IN")}${target.steps ? ` of ${target.steps.toLocaleString("en-IN")}` : ""}`, detail: null, state: "now" });
  for (const s of meals?.slots ?? []) {
    if (s.state !== "planned" || !s.meal || SLOT_AT[s.slot] + 2 < hourNow) continue;
    timeline.push({ at: `${SLOT_AT[s.slot] > 12 ? SLOT_AT[s.slot] - 12 : SLOT_AT[s.slot]}:00 ${SLOT_AT[s.slot] >= 12 ? "pm" : "am"}`, sort: Math.max(SLOT_AT[s.slot], hourNow + 0.01), title: `${s.slot[0].toUpperCase()}${s.slot.slice(1)} · ${s.meal.name}`, detail: `${s.meal.kcal} kcal · ${s.meal.protein} g protein`, state: "later" });
  }
  if (w && hard && !doneToday) timeline.push({ at: "Later", sort: Math.max(18, hourNow + 0.02), title: `${w.title} · ${w.minutes} min`, detail: mode === "easy" ? "Taking it easy today" : null, state: "later" });
  timeline.push({ at: "Tonight", sort: 23, title: "Bed for 7 hours", detail: fresh?.sleep_minutes != null && fresh.sleep_minutes < 420 ? "Two short nights in a row pull readiness down" : null, state: "later" });
  timeline.sort((a, b) => a.sort - b.sort);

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
    groups.push({ title: "Recovery", note: "last night", rows: [
      { key: "sleep", label: "Sleep", value: fresh?.sleep_minutes != null ? hm(fresh.sleep_minutes) : "–", ...(fresh?.sleep_minutes != null ? (fresh.sleep_minutes >= 420 ? { vs: "7 h or more", tone: "good" as const } : { vs: `${420 - fresh.sleep_minutes} min short of 7 h`, tone: (fresh.sleep_minutes < 390 ? "bad" : "ok") as PanelRow["tone"] }) : { vs: "–", tone: "ok" as const }), href: "/wearables", spark: spark(series("sleep_minutes"), band("sleep_minutes")) },
      { key: "deep", label: "Deep sleep", value: fresh?.deep_sleep_minutes != null ? hm(fresh.deep_sleep_minutes) : "–", ...vsBand(fresh?.deep_sleep_minutes, band("deep_sleep_minutes"), true, " min"), href: "/wearables", spark: spark(series("deep_sleep_minutes"), band("deep_sleep_minutes")) },
      { key: "hrv", label: "HRV", value: fresh?.hrv_ms != null ? `${fresh.hrv_ms} ms` : "–", ...vsBand(fresh?.hrv_ms, band("hrv_ms"), true), href: "/wearables", spark: spark(series("hrv_ms"), band("hrv_ms")) },
      { key: "rhr", label: "Resting HR", value: fresh?.resting_hr != null ? `${fresh.resting_hr} bpm` : "–", ...vsBand(fresh?.resting_hr, band("resting_hr"), false), href: "/wearables", spark: spark(series("resting_hr"), band("resting_hr")) },
    ] });
  }
  const activity: PanelRow[] = [];
  if (on("wearables")) {
    activity.push({ key: "steps", label: "Steps", value: todayRow?.steps != null ? todayRow.steps.toLocaleString("en-IN") : "–", vs: target.steps ? (todayRow?.steps ?? 0) >= target.steps ? "target reached" : `${(target.steps - (todayRow?.steps ?? 0)).toLocaleString("en-IN")} to ${target.steps.toLocaleString("en-IN")}` : "no target", tone: target.steps && (todayRow?.steps ?? 0) >= target.steps ? "good" : "ok", href: target.steps ? "/wearables" : "/targets#steps", spark: spark(series("steps"), band("steps")) });
    activity.push({ key: "active", label: "Active", value: todayRow?.active_minutes != null ? `${todayRow.active_minutes} min` : "–", ...vsBand(todayRow?.active_minutes, band("active_minutes"), true, " min"), href: "/wearables", spark: spark(series("active_minutes"), band("active_minutes")) });
    activity.push({ key: "burn", label: "Burned", value: todayRow?.calories_burned != null ? todayRow.calories_burned.toLocaleString("en-IN") : "–", vs: "kcal so far", tone: "ok", href: "/wearables", spark: spark(series("calories_burned"), band("calories_burned")) });
  }
  if (on("fitness")) activity.push({ key: "workouts", label: "Workouts", value: planSessions ? `${weekSessions} of ${planSessions}` : String(weekSessions), vs: doneToday ? "done today" : w && hard ? `${w.title} today` : "this week", tone: doneToday ? "good" : "ok", href: "/fitness", spark: null });
  if (activity.length) groups.push({ title: "Activity", note: "today so far", rows: activity });
  if (on("food_diary")) {
    const left = (have: number, goal: number | null, unit: string) => (goal ? (have >= goal ? "target reached" : `${(goal - have).toLocaleString("en-IN")}${unit} to go`) : "no target");
    groups.push({ title: "Fuel", note: target.kcal ? `target ${target.kcal.toLocaleString("en-IN")} kcal · ${target.protein ?? "–"} g` : "today", rows: [
      { key: "kcal", label: "Calories", value: eaten.kcal.toLocaleString("en-IN"), vs: target.kcal ? (eaten.kcal > target.kcal ? `${(eaten.kcal - target.kcal).toLocaleString("en-IN")} over` : `${(target.kcal - eaten.kcal).toLocaleString("en-IN")} left`) : "no target", tone: target.kcal && eaten.kcal > target.kcal * 1.1 ? "bad" : "ok", href: "/food", spark: spark(kcalByDay, null) },
      { key: "protein", label: "Protein", value: `${eaten.protein} g`, vs: left(eaten.protein, target.protein, " g"), tone: target.protein && eaten.protein >= target.protein ? "good" : "ok", href: "/food", spark: spark(proteinByDay, null) },
      { key: "water", label: "Water", value: `${(waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} L`, vs: `of ${(target.waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} L`, tone: waterMl >= target.waterMl ? "good" : "ok", href: "/food", spark: null },
    ] });
  }
  if (on("body_recomp") && weight) {
    const fat = lastOf("body_fat_pct"), waist = lastOf("waist_cm"), fat0 = monthAgo("body_fat_pct"), waist0 = monthAgo("waist_cm");
    const delta = (a: number, b: number, unit: string, days: string) => `${a - b > 0 ? "+" : a - b < 0 ? "−" : "±"}${Math.abs(Math.round((a - b) * 10) / 10)}${unit} ${days}`;
    groups.push({ title: "Body", note: "", rows: [
      { key: "weight", label: "Weight", value: `${Number(weight.weight_kg)} kg`, vs: weekAgo ? delta(Number(weight.weight_kg), Number(weekAgo.weight_kg), " kg", "this week") : "–", tone: "ok", href: "/body", spark: spark(wSeries, null) },
      ...(fat ? [{ key: "fat", label: "Body fat", value: `${Number(fat.body_fat_pct)}%`, vs: fat0 && fat0 !== fat ? delta(Number(fat.body_fat_pct), Number(fat0.body_fat_pct), " pts", "in 30 days") : "–", tone: "ok" as const, href: "/body", spark: null }] : []),
      ...(waist ? [{ key: "waist", label: "Waist", value: `${Number(waist.waist_cm)} cm`, vs: waist0 && waist0 !== waist ? delta(Number(waist.waist_cm), Number(waist0.waist_cm), " cm", "in 30 days") : "–", tone: "ok" as const, href: "/body", spark: null }] : []),
    ] });
  }

  return {
    today, plan, mode, fresh,
    ready: r ? { score: r.score, reason: readinessReasons(r)[0] ?? null as ReadinessReason | null } : null,
    steps: { value: todayRow?.steps ?? null, target: target.steps },
    sleep: fresh?.sleep_minutes ?? null,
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
    next, timeline, groups,
    on: { food: on("food_diary"), wear: on("wearables"), body: on("body_recomp"), fit: on("fitness") },
  };
}
