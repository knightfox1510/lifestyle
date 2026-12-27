import { getSession } from "@/lib/session";
import { addDays, dayOfWeek, lastNDays, localDate, localTime, shortDate, startOfLocalDayIso, todayIn } from "@/lib/dates";
import { Card, EmptyState, cx } from "@/components/ui";
import { LineChart } from "@/components/charts";
import type { BodyGoals, BodyMetric, FoodEntry, MedicalProfile, NutritionGoals } from "@/lib/types";
import { BMI_LABEL, ageOn, bmi, bmiBand, bmr, healthyWeightRange, proteinRange, waistRisk, waistToHeight } from "@/modules/body/stats";
import { maintenanceCalories } from "@/modules/food/meta";
import { totals } from "@/modules/food/meta";
import { BodyBasicsForm, BodyGoalsForm, WeightForm } from "./forms";
import { deleteBodyMetric, updateBodyMetric } from "./actions";
import { EditRecord, type EditField } from "@/components/edit-record";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { loadPlan } from "@/lib/recomp";
import { Block, StatChips } from "@/components/blocks";
import { Climb } from "@/components/body/climb";
import { BodyMap } from "@/components/body/body-map";
import { composition, goalPace, proteinTarget, recompVerdict, weeklyRate } from "@/modules/body/recomp";
import { setsByMuscle, type StrengthSet } from "@/modules/body/muscles";
import { ActionForm } from "@/components/action-form";
import { loadMovers } from "@/lib/movers";
import { emptyKcalByDay } from "@/lib/empty-kcal";
import { SettingsText } from "@/components/settings-text";

const BODY_FIELDS: EditField[] = [
  { name: "when", label: "Date & time", type: "datetime-local" },
  { name: "weight_kg", label: "Weight (kg)", type: "number", min: 20, max: 350 },
  { name: "body_fat_pct", label: "Body fat %", type: "number", min: 2, max: 75 },
  { name: "waist_cm", label: "Waist (cm)", type: "number" },
  { name: "hip_cm", label: "Hip (cm)", type: "number" },
  { name: "chest_cm", label: "Chest (cm)", type: "number" },
  { name: "arm_cm", label: "Arm (cm)", type: "number" },
  { name: "thigh_cm", label: "Thigh (cm)", type: "number" },
  { name: "resting_hr", label: "Resting heart rate", type: "number", step: 1 },
  { name: "bp_systolic", label: "BP systolic", type: "number", step: 1 },
  { name: "bp_diastolic", label: "BP diastolic", type: "number", step: 1 },
  { name: "blood_glucose_mgdl", label: "Blood sugar (mg/dL)", type: "number", step: 1 },
  { name: "glucose_context", label: "Sugar taken", type: "select", allowEmpty: true, options: [{ value: "fasting", label: "Fasting" }, { value: "post_meal", label: "After a meal" }, { value: "random", label: "Random" }] },
  { name: "notes", label: "Notes", type: "textarea", maxLength: 500 },
];

export const metadata = { title: "Body" };

export default async function BodyPage() {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const canWrite = session.accessTo("body_recomp", ownerId) === "write";
  const isOwner = ownerId === session.userId;
  const foodVisible = session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) !== "none";
  const from = startOfLocalDayIso(addDays(today, -180));

  const medicalOn = session.isModuleEnabled("medical_records") && session.accessTo("medical_records", ownerId) !== "none";
  const fitnessOn = session.isModuleEnabled("fitness") && session.accessTo("fitness", ownerId) !== "none";
  const t = await getT(session);
  // What moves your weight: 16 weeks compared, loaded alongside everything else.
  const moversP = loadMovers(session, ownerId, today).catch(() => null);
  // The body plan, if any: its height, sex and age fill in what the medical profile doesn't have.
  const planP = loadPlan(session, ownerId);
  const { data: liftRows } = fitnessOn ? await session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", ownerId).gte("performed_on", addDays(today, -27)).limit(2000) : { data: [] };
  const [{ data: m }, { data: g }, food, ng, mp] = await Promise.all([
    session.supabase.from("body_metrics").select("*").eq("owner_id", ownerId).gte("measured_at", from).order("measured_at"),
    session.supabase.from("body_goals").select("*").eq("owner_id", ownerId).maybeSingle(),
    foodVisible
      ? session.supabase.from("food_entries").select("eaten_at, calories, protein_g, carbs_g, fat_g, fiber_g").eq("owner_id", ownerId).gte("eaten_at", startOfLocalDayIso(addDays(today, -42)))
      : Promise.resolve({ data: [] }),
    foodVisible ? session.supabase.from("nutrition_goals").select("calories, activity_level, protein_g").eq("owner_id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
    medicalOn ? session.supabase.from("medical_profiles").select("height_cm, sex, date_of_birth").eq("owner_id", ownerId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const profile = mp.data as Pick<MedicalProfile, "height_cm" | "sex" | "date_of_birth"> | null;
  const metrics = (m ?? []) as BodyMetric[];
  const goals = g as BodyGoals | null;
  const weights = metrics.filter((x) => x.weight_kg !== null).map((x) => ({ date: localDate(x.measured_at, tz), value: Number(x.weight_kg) }));
  // One point per day (last reading wins).
  const byDay = new Map(weights.map((w) => [w.date, w.value]));
  const daily = [...byDay.entries()].map(([date, value]) => ({ date, value }));
  const latest = daily.at(-1)?.value ?? null;
  const weekAgo = daily.filter((d) => d.date <= addDays(today, -7)).at(-1)?.value ?? null;
  const monthAgo = daily.filter((d) => d.date <= addDays(today, -30)).at(-1)?.value ?? null;
  const target = goals?.target_weight_kg != null ? Number(goals.target_weight_kg) : null;
  const start = goals?.start_weight_kg != null ? Number(goals.start_weight_kg) : daily[0]?.value ?? null;
  const progress = latest !== null && target !== null && start !== null && start !== target ? Math.max(0, Math.min(100, ((start - latest) / (start - target)) * 100)) : null;

  // Weekly (Mon–Sun) average intake vs weight change.
  const entries = ((food.data ?? []) as Pick<FoodEntry, "eaten_at" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g">[]);
  const weekStart = (d: string) => addDays(d, -((dayOfWeek(d) + 6) % 7));
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(weekStart(today), -7 * (5 - i)));
  // Drinks' empty calories (private log, number only) count towards intake too.
  const emptyKcal = foodVisible ? await emptyKcalByDay(session, ownerId, weeks[0], today) : new Map<string, number>();
  const weekRows = weeks.map((ws) => {
    const days = lastNDays(addDays(ws, 6), 7).filter((d) => d <= today);
    const dayTotals = days.map((d) => totals(entries.filter((e) => localDate(e.eaten_at, tz) === d)).calories + (emptyKcal.get(d) ?? 0)).filter((c) => c > 0);
    const w = daily.filter((x) => x.date >= ws && x.date <= addDays(ws, 6)).map((x) => x.value);
    return {
      ws,
      avgKcal: dayTotals.length ? Math.round(dayTotals.reduce((a, b) => a + b, 0) / dayTotals.length) : null,
      loggedDays: dayTotals.length,
      avgWeight: w.length ? Math.round((w.reduce((a, b) => a + b, 0) / w.length) * 10) / 10 : null,
    };
  });
  const kcalGoal = (ng.data as Pick<NutritionGoals, "calories"> | null)?.calories ?? null;
  const delta = (a: number | null) => (latest !== null && a !== null ? Math.round((latest - a) * 10) / 10 : null);
  const fmtDelta = (d: number | null) => (d === null ? "–" : `${d > 0 ? "+" : ""}${d} kg`);

  // Body numbers from height (medical profile, else the body plan's setup), latest weight and waist.
  const plan = await planP;
  const pp = plan?.person;
  const height = profile?.height_cm != null ? Number(profile.height_cm) : pp?.heightCm ?? null;
  const planAge = pp?.age != null && plan ? pp.age + Math.floor((Date.parse(today) - Date.parse(plan.updated_at.slice(0, 10))) / (365.25 * 864e5)) : null;
  const age = profile?.date_of_birth ? ageOn(profile.date_of_birth, today) : planAge;
  const sex = profile?.sex ?? pp?.sex ?? null;
  const fromPlan = Boolean(pp && (profile?.height_cm == null || !profile?.sex || !profile?.date_of_birth) && (pp.heightCm || pp.sex || pp.age));
  const waist = [...metrics].reverse().find((x) => x.waist_cm != null)?.waist_cm ?? null;
  const bmiNow = latest !== null && height ? bmi(latest, height) : null;
  const band = bmiNow !== null ? bmiBand(bmiNow) : null;
  const range = height ? healthyWeightRange(height) : null;
  const whtr = waist !== null && height ? waistToHeight(Number(waist), height) : null;
  const waistHigh = waist !== null ? waistRisk(Number(waist), sex) : null;
  const activity = (ng.data as Pick<NutritionGoals, "activity_level"> | null)?.activity_level ?? "moderate";
  const bmrNow = latest !== null && height && age ? bmr(latest, height, age, sex) : null;
  const maintenance = latest !== null && height && age ? maintenanceCalories({ weightKg: latest, heightCm: height, age, sex, activity }) : null;
  const protein = latest !== null ? proteinRange(latest) : null;

  // Recomposition: weight and body-fat trend over 4 weeks, lean mass, protein and readiness.
  const last28 = daily.filter((d) => d.date >= addDays(today, -28));
  const wRate = weeklyRate(last28);
  const fats = metrics.filter((x) => x.body_fat_pct !== null && localDate(x.measured_at, tz) >= addDays(today, -28)).map((x) => ({ date: localDate(x.measured_at, tz), value: Number(x.body_fat_pct) }));
  const fatRate = weeklyRate(fats);
  const lastFat = [...metrics].reverse().find((x) => x.body_fat_pct !== null);
  const comp = latest !== null && lastFat ? composition(latest, Number(lastFat.body_fat_pct)) : null;
  const verdict = recompVerdict({ weightRate: wRate, weightKg: latest, fatRate });
  // Your own protein goal (Food → Goals) wins; otherwise 1.6 g per kg, the same rule Food uses.
  const pTarget = (ng.data as { protein_g: number | null } | null)?.protein_g ?? (latest !== null ? proteinTarget(latest) : null);
  const proteinDays = pTarget && foodVisible ? lastNDays(today, 7).filter((d) => totals(entries.filter((e) => localDate(e.eaten_at, tz) === d)).protein_g >= pTarget).length : null;
  const lifts = ((liftRows ?? []) as StrengthSet[]);
  const VERDICT = {
    on_track: { tone: "green" as const, title: t("Recomp is on track"), body: t("Fat is coming off at a pace that keeps muscle.") },
    too_fast: { tone: "orange" as const, title: t("Losing a bit fast"), body: t("Over 1% of your weight a week risks muscle. Eat a little more, keep protein high and keep lifting.") },
    stalled: { tone: "yellow" as const, title: t("Weight has levelled off"), body: t("Flat for weeks: trim about 200 kcal a day or add a walk, and keep lifting.") },
    gaining: { tone: "orange" as const, title: t("Weight is creeping up"), body: t("Check portions and weekends; protein and lifting stay the same.") },
    early: { tone: "lilac" as const, title: t("Weigh in a few times"), body: t("Three weigh-ins over a week or more and Daybeat shows your trend.") },
  }[verdict];
  const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;
  // Your own goal: the pace you need, when you'd get there, and body fat still to go.
  const targetFat = goals?.target_body_fat_pct != null ? Number(goals.target_body_fat_pct) : null;
  const pace = latest !== null && target !== null ? goalPace({ latest, target, targetDate: goals?.target_date ?? null, today, rate: wRate, bodyFat: lastFat ? Number(lastFat.body_fat_pct) : null, targetBodyFat: targetFat }) : null;
  const PACE = {
    reached: { tone: "green" as const, text: t("You've reached your target weight.") },
    ahead: { tone: "green" as const, text: t("Ahead of plan.") },
    on_track: { tone: "green" as const, text: t("On track for your date.") },
    behind: { tone: "orange" as const, text: t("Behind plan.") },
    wrong_way: { tone: "orange" as const, text: t("Heading the wrong way for your goal.") },
    no_trend: { tone: "lilac" as const, text: t("A few more weigh-ins and Daybeat can tell your pace.") },
    no_date: { tone: "blue" as const, text: t("Add a date to see if you're on pace.") },
  };
  const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  const mv = await moversP;
  const FACTOR_ICON = { sleep: "😴", steps: "👟", protein: "🥚", lifting: "🏋️", calories: "🍽️" } as const;
  const kgw = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)} kg`;
  return (
    <div className="space-y-4">
      {/* The plan: an invitation until there is one, then a short line to it. */}
      {!plan && canWrite ? (
        <Link href="/body/plan" className="pressable flex items-center gap-3 rounded-[22px] bg-ink px-4 py-3.5 text-cream">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{t("Make a plan for your goal")}</span>
            <span className="block text-[12px] opacity-75">{t("Calories, protein, steps and workouts that fit what you have, on Today every day.")}</span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      ) : null}
      <Block tone={VERDICT.tone}>
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-80">{t("Fat loss and recomposition")}</p>
        <p className="font-display mt-1 text-[28px] leading-[1.02]">{VERDICT.title}<span className="text-orange">.</span></p>
        <p className="mt-1.5 max-w-prose text-[13px] opacity-90">{VERDICT.body}</p>
        {plan ? (
          <Link href="/body/plan" className="pressable mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-bg/40 px-3 py-2 text-[13px]">
            <span><strong>{t("Your plan")}</strong> · {(plan.overrides.kcal ?? plan.targets.kcal).toLocaleString()} kcal · {plan.overrides.protein ?? plan.targets.protein} g {t("protein")}</span>
            <span aria-hidden>→</span>
          </Link>
        ) : null}
      </Block>
      {/* One row: where you are, how it's moving, and the habit that protects muscle. */}
      <StatChips
        items={[
          { tone: "blue", value: latest !== null ? `${latest}` : "–", label: t("kg now") },
          { tone: "green", value: fmtDelta(delta(weekAgo)).replace(" kg", ""), label: t("7 days") },
          { tone: "lilac", value: wRate !== null ? signed(wRate) : "–", label: t("kg a week") },
          { tone: "yellow", value: proteinDays !== null ? `${proteinDays}/7` : "–", label: t("protein") },
        ]}
      />

      {pace && target !== null ? (
        <Card tone={PACE[pace.status].tone} className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Your goal")}</h2>
            <a href="#goal" className="text-[12px] text-fg-muted underline">{t("Edit")}</a>
          </div>
          <p className="font-display text-[22px] leading-tight">
            {t("{kg} kg", { kg: target })}{targetFat !== null ? ` · ${targetFat}%` : ""}{goals?.target_date ? <span className="text-fg-muted"> {t("by {date}", { date: longDate(goals.target_date) })}</span> : null}
          </p>
          <p className="text-[14px] font-medium">{PACE[pace.status].text}</p>
          <ul className="space-y-0.5 text-[13px] text-fg-muted">
            {pace.kgToGo !== 0 ? <li>{pace.kgToGo > 0 ? t("{n} kg to lose", { n: pace.kgToGo }) : t("{n} kg to gain", { n: -pace.kgToGo })}{pace.fatToGo !== null && pace.fatToGo > 0 ? ` · ${t("{n} body-fat points to go", { n: pace.fatToGo })}` : ""}</li> : null}
            {pace.needKgPerWeek !== null && pace.status !== "reached" ? <li>{t("Needs {need} kg a week; you're at {now}.", { need: signed(pace.needKgPerWeek), now: wRate !== null ? signed(wRate) : "–" })}</li> : null}
            {pace.eta ? <li>{t("At this pace you'd get there around {date}.", { date: longDate(pace.eta) })}</li> : null}
            {comp ? <li>{t("Lean mass {kg} kg · fat {fat} kg", { kg: comp.leanKg, fat: comp.fatKg })} · {t("30 days {d}", { d: fmtDelta(delta(monthAgo)) })}</li> : <li>{t("30 days {d}", { d: fmtDelta(delta(monthAgo)) })}</li>}
          </ul>
          {progress !== null && start !== null && latest !== null && target !== null ? (
            <>
              <Climb ownerId={ownerId} start={start} target={target} latest={latest} milestones={goals?.milestones ?? []} />
              <p className="text-[12px] tabular-nums text-fg-muted">{t("{pct}% of the way up", { pct: Math.round(progress) })}</p>
            </>
          ) : null}
        </Card>
      ) : canWrite ? (
        <a href="#goal" className="pressable block rounded-[22px] border-[1.5px] border-dashed border-border px-4 py-3 text-[14px] font-medium">{t("Set a target weight, body fat and date to see if you're on pace →")}</a>
      ) : null}

      {canWrite ? <div id="log" className="scroll-mt-24"><WeightForm ownerId={ownerId} last={latest} /></div> : null}

      {mv ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">{t("What moves your weight")}</h2>
          {mv.movers.length ? (
            <ul className="space-y-2.5">
              {mv.movers.slice(0, 3).map((x) => (
                <li key={x.factor} className="flex items-start gap-3">
                  <span className="text-[22px] leading-none" aria-hidden>{FACTOR_ICON[x.factor]}</span>
                  <span className="min-w-0 flex-1 text-[14px]">
                    <b>{t("Weeks with {split}", { split: t(x.split) })}</b>
                    <span className="block text-fg-muted">{t("{a} a week, against {b} in other weeks", { a: kgw(x.better), b: kgw(x.worse) })} <span className="text-[12px]">({t("{n} vs {m} weeks", { n: x.weeksBetter, m: x.weeksWorse })})</span></span>
                  </span>
                  <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold", x.helps ? "bg-green text-cream" : "bg-orange text-ink")}>{x.helps ? t("helps") : t("works against")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-fg-muted">{mv.weeks < 6 ? t("After about six weeks of weigh-ins (with sleep, steps, food or lifts logged), Daybeat shows which of your habits line up with your weight moving.") : t("Nothing stands out yet: your weeks look alike. Keep logging and this fills in.")}</p>
          )}
          <p className="text-[12px] text-fg-muted">{t("From your own weeks, not a rule: they go together, which doesn't prove one causes the other.")}</p>
        </Card>
      ) : null}

      {fitnessOn ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Sets by muscle")}</h2>
            <Link href="/fitness/strength" className="text-[13px] font-medium text-accent">{lifts.length ? t("Strength →") : t("Log a lift →")}</Link>
          </div>
          <BodyMap sets={setsByMuscle(lifts, addDays(today, -27))} sex={sex} />
        </Card>
      ) : null}

      <Card id="basics" className="scroll-mt-20 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Your body numbers</h2>
          {medicalOn && canWrite && height ? <BodyBasicsForm ownerId={ownerId} height={height} need={{ height: false, sex: !sex, dob: !age }} /> : null}
        </div>
        {!height ? (
          medicalOn && canWrite ? (
            <div className="space-y-2">
              <p className="text-sm text-fg-muted">Add height to see BMI, a healthy weight range for your height and daily calorie needs.</p>
              <BodyBasicsForm ownerId={ownerId} height={null} need={{ height: true, sex: !sex, dob: !age }} />
            </div>
          ) : (
            <p className="text-sm text-fg-muted"><SettingsText text={`Height is kept in the medical profile${medicalOn ? "" : " (turn on Medical records in Settings → Features)"}.`} /></p>
          )
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-fg-muted">BMI</p>
              <p className={cx("text-2xl font-display tabular-nums", band === "obese" && "text-danger", band === "over" && "text-sun")}>{bmiNow ?? "–"}</p>
              {band ? <p className="text-xs text-fg-muted">{BMI_LABEL[band]}</p> : <p className="text-xs text-fg-muted">log a weight</p>}
            </div>
            <div>
              <p className="text-xs text-fg-muted">Healthy weight for {height} cm</p>
              <p className="text-2xl font-display tabular-nums">{range ? `${Math.round(range.low)}–${Math.round(range.high)}` : "–"}<span className="text-sm font-normal text-fg-muted"> kg</span></p>
              <p className="text-xs text-fg-muted">BMI 18.5–22.9</p>
            </div>
            <div>
              <p className="text-xs text-fg-muted">Waist ÷ height</p>
              <p className={cx("text-2xl font-display tabular-nums", whtr?.band === "high" && "text-danger", whtr?.band === "raised" && "text-sun")}>{whtr ? whtr.value.toFixed(2) : "–"}</p>
              <p className="text-xs text-fg-muted">{whtr ? (whtr.band === "ok" ? "under 0.5 · good" : whtr.band === "raised" ? "aim for under 0.5" : "high · aim for under 0.5") : "log a waist measurement"}{waistHigh ? " · waist above the Indian cut-off" : ""}</p>
            </div>
            <div>
              <p className="text-xs text-fg-muted">Calories to maintain</p>
              <p className="text-2xl font-display tabular-nums">{maintenance ? `~${maintenance.toLocaleString("en-IN")}` : "–"}</p>
              <p className="text-xs text-fg-muted">{bmrNow ? `at rest ${bmrNow.toLocaleString("en-IN")} · ${activity.replace("_", " ")}` : "needs age and sex"}</p>
            </div>
          </div>
        )}
        {fromPlan && height ? <p className="text-xs text-fg-muted">{t("Height, sex and age come from your body plan's setup.")}</p> : null}
        {protein ? <p className="text-xs text-fg-muted">Protein: at least {protein.rda} g a day (0.8 g/kg); {protein.active[0]}–{protein.active[1]} g when losing fat or strength training.</p> : null}
        <p className="text-xs text-fg-muted">BMI uses the cut-offs for Indian adults (overweight from 23). It doesn&apos;t see muscle, so waist ÷ height is often the better guide. Not a diagnosis.</p>
      </Card>

      {canWrite ? <div id="goal" className="scroll-mt-20"><BodyGoalsForm ownerId={ownerId} goals={goals} current={latest} /></div> : null}

      {daily.length ? (
        <Card>
          <LineChart
            title="Weight"
            subtitle="Last 6 months"
            points={daily.map((d) => ({ date: d.date, value: d.value, label: shortDate(d.date), tooltip: `${shortDate(d.date)}: ${d.value} kg` }))}
            unit=" kg"
            target={target}
            targetLabel={target !== null ? `Target ${target} kg` : undefined}
            guide={plan ? { from: { date: plan.started_on, value: plan.person.weightKg }, to: { date: addDays(plan.started_on, plan.targets.weeks * 7), value: plan.targets.blockTargetKg }, label: t("Your plan, {kg} kg by {date}", { kg: plan.targets.blockTargetKg, date: shortDate(addDays(plan.started_on, plan.targets.weeks * 7)) }) } : undefined}
          />
        </Card>
      ) : (
        <EmptyState title="No weigh-ins yet">Log your weight a few times a week (same time of day) for a reliable trend.</EmptyState>
      )}

      {foodVisible ? (
        <Card className="overflow-x-auto">
          <h2 className="mb-1 text-sm font-semibold">Calories vs. weight, by week</h2>
          <p className="mb-2 text-xs text-fg-muted">Average daily intake on logged days, next to average weight. A steady deficit should show as a slow downward weight trend.</p>
          <table className="w-full min-w-[420px] text-sm tabular-nums">
            <thead className="text-xs text-fg-muted">
              <tr>
                <th className="text-left font-medium">Week of</th>
                <th className="text-right font-medium">Avg kcal/day</th>
                <th className="text-right font-medium">Days logged</th>
                <th className="text-right font-medium">Avg weight</th>
                <th className="text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody>
              {weekRows.map((w, i) => {
                const prev = weekRows[i - 1]?.avgWeight ?? null;
                const ch = prev !== null && w.avgWeight !== null ? Math.round((w.avgWeight - prev) * 10) / 10 : null;
                return (
                  <tr key={w.ws} className="border-t border-border">
                    <td className="py-1.5 text-left">{shortDate(w.ws)}</td>
                    <td className={cx("text-right", Boolean(kcalGoal && w.avgKcal && w.avgKcal > kcalGoal * 1.05) && "text-danger")}>{w.avgKcal ?? "–"}{kcalGoal && w.avgKcal ? <span className="text-xs text-fg-muted"> / {kcalGoal}</span> : null}</td>
                    <td className="text-right text-fg-muted">{w.loggedDays}</td>
                    <td className="text-right">{w.avgWeight ?? "–"}</td>
                    <td className="text-right">{ch === null ? "–" : `${ch > 0 ? "+" : ""}${ch}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : null}

      {metrics.some((x) => x.waist_cm || x.hip_cm || x.body_fat_pct) ? (
        <Card className="overflow-x-auto">
          <h2 className="mb-2 text-sm font-semibold">Measurements</h2>
          <table className="w-full min-w-[480px] text-sm tabular-nums">
            <thead className="text-xs text-fg-muted">
              <tr><th className="text-left font-medium">Date</th><th className="text-right font-medium">Body fat</th><th className="text-right font-medium">Waist</th><th className="text-right font-medium">Hip</th><th className="text-right font-medium">Chest</th><th className="text-right font-medium">Arm</th><th className="text-right font-medium">Thigh</th><th /></tr>
            </thead>
            <tbody>
              {[...metrics].reverse().filter((x) => x.waist_cm || x.hip_cm || x.body_fat_pct || x.chest_cm || x.arm_cm || x.thigh_cm).slice(0, 12).map((x) => (
                <tr key={x.id} className="border-t border-border">
                  <td className="py-1.5 text-left">{shortDate(localDate(x.measured_at, tz))}</td>
                  <td className="text-right">{x.body_fat_pct ? `${x.body_fat_pct}%` : "–"}</td>
                  <td className="text-right">{x.waist_cm ?? "–"}</td>
                  <td className="text-right">{x.hip_cm ?? "–"}</td>
                  <td className="text-right">{x.chest_cm ?? "–"}</td>
                  <td className="text-right">{x.arm_cm ?? "–"}</td>
                  <td className="text-right">{x.thigh_cm ?? "–"}</td>
                  <td className="text-right">
                    {isOwner ? (
                      <ActionForm action={deleteBodyMetric.bind(null, x.id)}>
                        <button className="text-xs text-fg-muted hover:text-danger" aria-label="Delete entry">✕</button>
                      </ActionForm>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {metrics.length ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-fg-muted">All entries (tap ✎ to fix one)</summary>
          <ul className="mt-2 divide-y divide-border">
            {[...metrics].reverse().map((x) => {
              const parts = [
                x.weight_kg != null ? `${x.weight_kg} kg` : null,
                x.body_fat_pct != null ? `${x.body_fat_pct}% fat` : null,
                x.waist_cm != null ? `waist ${x.waist_cm}` : null,
                x.hip_cm != null ? `hip ${x.hip_cm}` : null,
                x.bp_systolic != null ? `BP ${x.bp_systolic}/${x.bp_diastolic}` : null,
                x.resting_hr != null ? `HR ${x.resting_hr}` : null,
                x.blood_glucose_mgdl != null ? `sugar ${x.blood_glucose_mgdl}${x.glucose_context ? ` (${x.glucose_context.replace("_", " ")})` : ""}` : null,
              ].filter(Boolean);
              return (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span>{shortDate(localDate(x.measured_at, tz))} {localTime(x.measured_at, tz)} · {parts.join(" · ")}</span>
                  <span className="flex items-center gap-1">
                    {canWrite ? (
                      <EditRecord
                        fields={BODY_FIELDS}
                        values={{
                          when: `${localDate(x.measured_at, tz)}T${localTime(x.measured_at, tz)}`,
                          weight_kg: x.weight_kg, body_fat_pct: x.body_fat_pct, waist_cm: x.waist_cm, hip_cm: x.hip_cm, chest_cm: x.chest_cm, arm_cm: x.arm_cm, thigh_cm: x.thigh_cm,
                          resting_hr: x.resting_hr, bp_systolic: x.bp_systolic, bp_diastolic: x.bp_diastolic, blood_glucose_mgdl: x.blood_glucose_mgdl, glucose_context: x.glucose_context, notes: x.notes,
                        }}
                        onSave={updateBodyMetric.bind(null, x.id, ownerId)}
                      />
                    ) : null}
                    {isOwner ? (
                      <ActionForm action={deleteBodyMetric.bind(null, x.id)}>
                        <button className="text-xs text-fg-muted hover:text-danger" aria-label="Delete entry">✕</button>
                      </ActionForm>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
