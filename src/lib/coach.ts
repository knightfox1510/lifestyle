import "server-only";
import { recompCoachText } from "@/modules/body/coach-text";
import type { StrengthSet } from "@/modules/body/muscles";

import type { AppSession } from "@/lib/session";
import type { BladderEvent, Medicine, MedicineDose, Supplement } from "@/lib/types";
import { addDays, dayOfWeek, lastNDays, localDate, localTime, startOfLocalDayIso, todayIn } from "@/lib/dates";
import { buildMedicalContext } from "@/lib/ai/context";
import { COACH_SOURCES, coachFacts, factLines, type CoachFacts, type CoachSource } from "@/modules/coach/facts";
import { coachCheckin, type CheckinPlan } from "@/modules/coach/checkin";
import { adherence, doseLabel } from "@/modules/medicines/logic";
import { TIMING_LABEL } from "@/modules/supplements/meta";
import { drinksOf } from "@/modules/private-log/meta";
import { PHASE_LABEL, cycleStats, cycleStatus, periodsFrom, type CycleDay, pregnancyStatus } from "@/modules/cycle/logic";
import { aiCanCountDrinks, emptyKcalByDay } from "@/lib/empty-kcal";
import { supplementNutrientsByDay, supplementRows } from "@/lib/supplement-nutrients";

/** The sources this person's data can be included from (feature on, shared with the asker, not hidden). */
export function coachSourcesFor(session: AppSession, ownerId: string): CoachSource[] {
  const drinksOk = aiCanCountDrinks(session, ownerId);
  return COACH_SOURCES.filter((s) => session.isModuleEnabled(s.module) && session.isShown(s.module) && session.accessTo(s.module, ownerId) !== "none" && (s.key !== "alcohol" || drinksOk)).map((s) => s.key);
}

const ageFrom = (dob: string | null | undefined, today: string) => {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
};

/**
 * Loads the chosen data for the coach and turns it into facts (numbers we
 * computed) plus short text sections (medicines, supplements, medical
 * history, cycle, bladder). Reads go through the asker's RLS-bound client.
 */
export async function loadCoachData(session: AppSession, ownerId: string, wanted: CoachSource[], periodDays: number) {
  const allowed = new Set(coachSourcesFor(session, ownerId));
  const inc = new Set(wanted.filter((w) => allowed.has(w)));
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const from = addDays(today, -(periodDays - 1));
  const fromIso = startOfLocalDayIso(from);
  const db = session.supabase;
  const q = <T,>(on: boolean, p: () => PromiseLike<{ data: T | null }>) => (on ? p() : Promise.resolve({ data: null as T | null }));

  const [profile, ngoals, food, metrics, bgoals, wear, workouts, lifts, wear70, checkins, meds, doses, sups, cycle, cycleSet, bladder, drinks] = await Promise.all([
    q(session.isModuleEnabled("medical_records") && session.accessTo("medical_records", ownerId) !== "none", () => db.from("medical_profiles").select("height_cm, sex, date_of_birth").eq("owner_id", ownerId).maybeSingle()),
    q(allowed.has("food"), () => db.from("nutrition_goals").select("calories, protein_g, carbs_g, fat_g, fiber_g, goal, diet_type, activity_level").eq("owner_id", ownerId).maybeSingle()),
    q(inc.has("food"), () => db.from("food_entries").select("eaten_at, description, calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", ownerId).gte("eaten_at", fromIso).limit(5000)),
    q(inc.has("body"), () => db.from("body_metrics").select("measured_at, weight_kg, waist_cm, body_fat_pct, bp_systolic, bp_diastolic, blood_glucose_mgdl, glucose_context").eq("owner_id", ownerId).gte("measured_at", fromIso).order("measured_at")),
    q(inc.has("body"), () => db.from("body_goals").select("target_weight_kg, target_date, target_body_fat_pct").eq("owner_id", ownerId).maybeSingle()),
    q(inc.has("wearables"), () => db.from("wearable_daily").select("day, steps, sleep_minutes, deep_sleep_minutes, resting_hr, hrv_ms, active_minutes, calories_burned").eq("owner_id", ownerId).gte("day", from)),
    q(inc.has("fitness"), () => db.from("workout_logs").select("performed_on, kind, title, status, duration_minutes").eq("owner_id", ownerId).gte("performed_on", from)),
    q(inc.has("fitness"), () => db.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", ownerId).gte("performed_on", addDays(today, -83)).limit(3000)),
    q(inc.has("wearables"), () => db.from("wearable_daily").select("day, hrv_ms, resting_hr, sleep_minutes").eq("owner_id", ownerId).gte("day", addDays(today, -70))),
    q(inc.has("checkin"), () => db.from("daily_checkins").select("checkin_date, sleep_hours, sleep_quality, mood, energy, stress").eq("owner_id", ownerId).gte("checkin_date", from)),
    q(inc.has("medicines"), () => db.from("medicines").select("*").eq("owner_id", ownerId).eq("active", true).eq("include_in_ai", true)),
    q(inc.has("medicines"), () => db.from("medicine_doses").select("*").eq("owner_id", ownerId).gte("scheduled_date", addDays(today, -14))),
    q(inc.has("supplements"), () => db.from("supplements").select("*").eq("owner_id", ownerId).eq("active", true).eq("include_in_ai", true)),
    q(inc.has("cycle"), () => db.from("cycle_days").select("day, flow, symptoms").eq("owner_id", ownerId).gte("day", addDays(today, -200))),
    q(inc.has("cycle"), () => db.from("cycle_settings").select("mode, due_date").eq("owner_id", ownerId).maybeSingle()),
    q(inc.has("bladder"), () => db.from("bladder_events").select("occurred_at, kind").eq("owner_id", ownerId).gte("occurred_at", fromIso)),
    // Drinks only: nothing else from the private log is ever read for AI.
    q(inc.has("alcohol"), () => db.from("private_logs").select("kind, detail, amount, occurred_on, alcohol_g, kcal").eq("owner_id", ownerId).eq("kind", "alcohol").gte("occurred_on", from)),
  ]);

  type P = { height_cm: number | null; sex: "female" | "male" | "other" | null; date_of_birth: string | null } | null;
  const p = profile.data as P;
  const ng = ngoals.data as { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null; goal: string | null; diet_type: string | null; activity_level: "sedentary" | "light" | "moderate" | "active" | "very_active" | null } | null;

  const facts: CoachFacts = coachFacts({
    today,
    from,
    person: { heightCm: p?.height_cm ? Number(p.height_cm) : null, sex: p?.sex ?? null, age: ageFrom(p?.date_of_birth, today), activity: ng?.activity_level ?? null },
    food: inc.has("food")
      ? {
          entries: ((food.data ?? []) as { eaten_at: string; description: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null }[]).map((e) => ({
            ...e,
            day: localDate(e.eaten_at, tz),
            hour: Number(localTime(e.eaten_at, tz).slice(0, 2)),
          })),
          goals: ng,
        }
      : undefined,
    body: inc.has("body")
      ? { metrics: ((metrics.data ?? []) as { measured_at: string }[]).map((m) => ({ ...(m as never as CoachMetric), day: localDate(m.measured_at, tz) })), goals: bgoals.data as never }
      : undefined,
    wearables: inc.has("wearables") ? ((wear.data ?? []) as never) : undefined,
    workouts: inc.has("fitness") ? ((workouts.data ?? []) as { performed_on: string; kind: string; title: string; status: string; duration_minutes: number | null }[]).map((w) => ({ day: w.performed_on, kind: w.kind, title: w.title, status: w.status, minutes: w.duration_minutes })) : undefined,
    checkins: inc.has("checkin") ? ((checkins.data ?? []) as { checkin_date: string }[]).map((c) => ({ ...(c as never as CoachCheckin), day: c.checkin_date })) : undefined,
  });

  const about: string[] = [];
  if (p?.height_cm || p?.sex || p?.date_of_birth) about.push(`About them: ${[p?.sex, ageFrom(p?.date_of_birth, today) != null ? `age ${ageFrom(p?.date_of_birth, today)}` : null, p?.height_cm ? `height ${p.height_cm} cm` : null].filter(Boolean).join(", ")}.`);
  if (ng) about.push(`Nutrition settings: goal ${ng.goal ?? "?"}, diet ${ng.diet_type ?? "any"}, activity ${ng.activity_level ?? "?"}${ng.calories ? `, current targets ${ng.calories} kcal / ${ng.protein_g ?? "?"} g protein / ${ng.carbs_g ?? "?"} g carbs / ${ng.fat_g ?? "?"} g fat` : ""}.`);

  const sections: string[] = [];
  const medList = (meds.data ?? []) as Medicine[];
  if (medList.length) {
    const adh = adherence(medList, (doses.data ?? []) as MedicineDose[], lastNDays(addDays(today, -1), 13));
    sections.push(
      ["Current medicines (some affect weight, appetite, blood sugar, heart rate or sleep: take that into account):", ...medList.map((m) => `- ${m.name}${m.strength ? ` ${m.strength}` : ""}${m.ingredients ? ` [${m.ingredients}]` : ""}: ${doseLabel(m)}${m.reason ? `, for ${m.reason}` : ""}`), adh.pct !== null ? `Adherence last 2 weeks: ${adh.pct}%.` : ""].filter(Boolean).join("\n"),
    );
  }
  const supList = (sups.data ?? []) as Supplement[];
  if (supList.length) {
    sections.push(`Supplements taken: ${supList.map((s) => `${s.name}${s.dose ? ` ${s.dose}` : ""} (${TIMING_LABEL[s.timing].toLowerCase()})`).join("; ")}. Don't suggest supplements they already take; say if one is unnecessary or worth checking with a doctor.`);
  }
  const cs0 = cycleSet.data as { mode: string; due_date: string | null } | null;
  if (inc.has("cycle") && cs0?.mode === "pregnant" && cs0.due_date) {
    const pg = pregnancyStatus(cs0.due_date, today);
    sections.push(`PREGNANT: week ${pg.weeks} (trimester ${pg.trimester}), due ${cs0.due_date}. Never suggest a calorie deficit, weight loss, fasting or new supplements; weight gain is expected. Keep training advice to what's generally safe in pregnancy and defer to their doctor.`);
  } else if (inc.has("cycle") && cs0?.mode === "conceive") {
    sections.push("Trying to conceive: avoid aggressive deficits; mention folic acid only as something to ask a doctor about.");
  }
  if (inc.has("cycle") && cs0?.mode !== "pregnant") {
    const periods = periodsFrom(((cycle.data ?? []) as CycleDay[]).sort((a, b) => a.day.localeCompare(b.day)));
    if (periods.length) {
      const st = cycleStatus(periods, today);
      const cs = cycleStats(periods);
      sections.push(`Menstrual cycle: typical ${cs.cycle}-day cycle${st.cycleDay ? `, today is day ${st.cycleDay}${st.phase ? ` (${PHASE_LABEL[st.phase].toLowerCase()})` : ""}` : ""}. Water retention before and during a period can add 0.5–2 kg on the scale; don't read that as fat gain.`);
    }
  }
  if (inc.has("bladder")) {
    const ev = (bladder.data ?? []) as Pick<BladderEvent, "occurred_at" | "kind">[];
    const leaks = ev.filter((e) => e.kind === "leak").length;
    const loggedDays = new Set(ev.map((e) => localDate(e.occurred_at, tz))).size;
    if (loggedDays) sections.push(`Bladder diary (urinary incontinence): ${(leaks / loggedDays).toFixed(1)} leaks/day over ${loggedDays} logged days. Prefer pelvic-floor-friendly training (avoid lots of jumping/heavy straining at first, breathe out on effort), keep caffeine/fizzy drinks low, and don't cut fluids to lose weight.`);
  }
  if (inc.has("alcohol")) {
    const rows = (drinks.data ?? []) as { kind: "alcohol"; detail: string | null; amount: number | null; occurred_on: string; alcohol_g: number | null; kcal: number | null }[];
    const total = rows.reduce((a, r) => a + drinksOf(r), 0);
    const days = new Set(rows.map((r) => r.occurred_on)).size;
    // Measured drinks carry their real calories (with mixers); older ones are about 70 kcal a standard drink.
    const kcal = rows.reduce((a, r) => a + (r.kcal != null ? Number(r.kcal) : drinksOf(r) * 70), 0);
    sections.push(`Alcohol: ${((total / periodDays) * 7).toFixed(1)} standard drinks a week on average (1 standard drink = 10 g alcohol), drinking on ${days} of ${periodDays} days, about ${Math.round((kcal / periodDays) * 7)} kcal a week of empty calories from drinks. These calories are NOT in the food-diary averages above: add them to intake when judging the energy balance. Factor in appetite the next day, sleep quality and recovery; be matter-of-fact, not preachy.`);
  }
  // Strength, protein and readiness for the recomposition goal.
  {
    const ms = (metrics.data ?? []) as { measured_at: string; weight_kg: number | null; body_fat_pct: number | null }[];
    const pts = (k: "weight_kg" | "body_fat_pct") => [...new Map(ms.filter((x) => x[k] != null).map((x) => [localDate(x.measured_at, tz), Number(x[k])])).entries()].map(([date, value]) => ({ date, value }));
    let proteinByDay: Map<string, number> | null = null;
    if (inc.has("food")) {
      proteinByDay = new Map();
      for (const e of (food.data ?? []) as { eaten_at: string; protein_g: number | null }[]) {
        const d = localDate(e.eaten_at, tz);
        proteinByDay.set(d, (proteinByDay.get(d) ?? 0) + Number(e.protein_g ?? 0));
      }
    }
    const text = recompCoachText({
      today,
      weekOf: (d) => addDays(d, -((dayOfWeek(d) + 6) % 7)),
      sets: ((lifts.data ?? []) as StrengthSet[]).map((s) => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) })),
      weights: inc.has("body") ? pts("weight_kg") : [],
      bodyFat: inc.has("body") ? pts("body_fat_pct") : [],
      proteinByDay,
      proteinGoal: ng?.protein_g ?? null,
      wearable: inc.has("wearables") ? ((wear70.data ?? []) as { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[]).sort((a, b) => a.day.localeCompare(b.day)) : null,
      from28: addDays(today, -27),
      last7: lastNDays(addDays(today, -1), 7),
    });
    if (text) sections.push(text);
  }
  let usedMedical = false;
  if (inc.has("medical")) {
    const med = await buildMedicalContext(session, ownerId);
    if (med.text) {
      sections.push(`Medical history & blood tests:\n${med.text.slice(0, 12_000)}`);
      usedMedical = true;
    }
  }

  return { facts, lines: [...about, ...factLines(facts)], sections, included: [...inc], usedHealth: usedMedical || inc.has("medicines") || inc.has("bladder") || inc.has("cycle"), today };
}

type CoachMetric = { weight_kg: number | null; waist_cm: number | null; body_fat_pct: number | null; bp_systolic: number | null; bp_diastolic: number | null; blood_glucose_mgdl: number | null; glucose_context: string | null };
type CoachCheckin = { sleep_hours: number | null; sleep_quality: number | null; mood: number | null; energy: number | null; stress: number | null };

/**
 * Today's coach check-in for you, if your latest plan's review date has
 * come: how the days since compare with the plan. Null otherwise.
 */
export async function loadCoachCheckin(session: AppSession) {
  if (!session.isShown("body_recomp")) return null;
  const db = session.supabase;
  const { data: rep } = await db.from("coach_reports").select("id, created_at, result").eq("owner_id", session.userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!rep) return null;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const since = localDate(rep.created_at, tz);
  const plan = (rep.result as { plan?: CheckinPlan }).plan;
  if (!plan?.review_in_days || addDays(since, plan.review_in_days) > today) return null;
  const sinceIso = startOfLocalDayIso(addDays(since, 1));
  const [{ data: food }, { data: wear }, { data: weights }] = await Promise.all([
    session.isModuleEnabled("food_diary") ? db.from("food_entries").select("eaten_at, calories, protein_g").eq("owner_id", session.userId).gte("eaten_at", sinceIso).limit(3000) : Promise.resolve({ data: [] }),
    session.isModuleEnabled("wearables") ? db.from("wearable_daily").select("day, steps").eq("owner_id", session.userId).gt("day", since) : Promise.resolve({ data: [] }),
    db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", session.userId).not("weight_kg", "is", null).gte("measured_at", startOfLocalDayIso(since)),
  ]);
  const byDay = new Map<string, { kcal: number; protein: number }>();
  const meals = (food ?? []) as { eaten_at: string; calories: number | null; protein_g: number | null }[];
  const supps = session.isModuleEnabled("food_diary") ? await supplementNutrientsByDay(session, session.userId, since, today) : {};
  for (const f of [...meals, ...supplementRows(supps, tz, meals)]) {
    const d = localDate(f.eaten_at, tz);
    if (d >= today) continue; // today isn't finished
    const x = byDay.get(d) ?? { kcal: 0, protein: 0 };
    x.kcal += Number(f.calories ?? 0);
    x.protein += Number(f.protein_g ?? 0);
    byDay.set(d, x);
  }
  for (const [d, k] of await emptyKcalByDay(session, session.userId, addDays(since, 1), addDays(today, -1))) {
    const x = byDay.get(d);
    if (x) x.kcal += k;
  }
  const facts = coachCheckin(plan, since, today, {
    foodByDay: [...byDay.values()],
    steps: ((wear ?? []) as { steps: number | null }[]).map((w) => Number(w.steps ?? 0)),
    weights: ((weights ?? []) as { measured_at: string; weight_kg: number }[]).map((w) => ({ day: localDate(w.measured_at, tz), kg: Number(w.weight_kg) })),
  });
  return facts.due ? { reportId: rep.id as string, facts } : null;
}
