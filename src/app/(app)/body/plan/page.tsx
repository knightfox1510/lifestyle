import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { buttonClass, Card, EmptyState } from "@/components/ui";
import { todayIn, shortDate, addDays } from "@/lib/dates";
import { dowOf, effectiveTargets, loadPlan, planCheckin, planMeals, planPerson, planToday, planWeekNo } from "@/lib/recomp";
import { dayWithMode, stepsForWeek } from "@/modules/recomp/plan";
import { MealList } from "./meal-list";
import { CheckinCard } from "@/components/today/checkin-card";
import type { Cuisine, Diet } from "@/modules/recomp/meals";
import { PlanSetupForm } from "./setup-form";
import { DayModePicker, StopPlan, TweakTargets } from "./plan-controls";

export const metadata = { title: "Body plan" };

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function BodyPlanPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  const t = await getT(session);
  const ownerId = session.subject.user_id;
  const canWrite = session.accessTo("body_recomp", ownerId) === "write";
  const { edit } = await searchParams;
  const [plan, person] = await Promise.all([loadPlan(session, ownerId), planPerson(session, ownerId)]);
  const today = todayIn(session.profile.timezone);
  const canFood = session.isModuleEnabled("food_diary") && session.accessTo("food_diary", ownerId) === "write";
  // Diet and cuisines from Food's settings, for a first plan.
  const { data: ng } = canFood || session.accessTo("food_diary", ownerId) !== "none" ? await session.supabase.from("nutrition_goals").select("diet_type, cuisines").eq("owner_id", ownerId).maybeSingle() : { data: null };
  const foodDiet = (ng?.diet_type as Diet | undefined) ?? "any";
  const foodCuisines = ((ng?.cuisines as string[] | null) ?? []).map((c) => (/south|tamil|kerala|andhra|karnataka/i.test(c) ? "south" : /maharash|gujar|west|konkan|goa/i.test(c) ? "west" : /north|punjab|delhi|mughlai|up\b/i.test(c) ? "north" : null)).filter(Boolean) as Cuisine[];

  if (!plan || edit) {
    if (!canWrite) return <EmptyState title={t("No plan yet")}>{t("They haven't made a body plan.")}</EmptyState>;
    const { known: _k, ...p } = person;
    return (
      <div className="space-y-3">
        <div className="space-y-1 px-1">
          <h2 className="font-display text-[24px] leading-tight">{plan ? t("Change your plan") : t("What do you have to work with?")}</h2>
          <p className="text-sm text-fg-muted">{t("The plan only uses what you choose here: your numbers, where you train, your time and what you enjoy. Change it any time.")}</p>
        </div>
        <PlanSetupForm ownerId={ownerId} initialSetup={plan ? { ...plan.setup, diet: plan.setup.diet ?? foodDiet, cuisines: plan.setup.cuisines ?? foodCuisines } : null} foodDefaults={{ diet: foodDiet, cuisines: foodCuisines }} initialPerson={plan ? { ...plan.person, weightKg: p.weightKg || plan.person.weightKg, targetKg: p.targetKg ?? plan.person.targetKg } : p} canFood={canFood} />
        {plan ? <Link href="/body/plan" className="block text-center text-sm text-fg-muted underline">{t("Cancel")}</Link> : null}
      </div>
    );
  }

  const tg = effectiveTargets(plan);
  const week = planWeekNo(plan, today);
  const stepsNow = plan.overrides.steps ?? stepsForWeek(tg, week);
  const dir = plan.setup.goal === "gain" ? "→" : "→";
  const todayDow = dowOf(today);
  const mode = plan.day_modes?.[today] ?? null;
  const now = await planToday(session, ownerId);
  const day = dayWithMode(tg, plan.week[todayDow], mode, week);
  const checkin = await planCheckin(session, plan, today);
  const checkinRecord = plan.checkins?.find((x) => x.week === week) ?? null;
  const meals = mode === "unwell" ? null : planMeals(plan, today, { kcal: day.kcal, protein: day.protein, training: day.workout.kind === "strength", eatingOut: mode === "eating_out" || mode === "party" }, now.bySlot);

  return (
    <div className="space-y-4">
      <div className="space-y-1 px-1">
        <p className="text-[13px] font-medium text-fg-muted">{t("Week {n} of {total}", { n: Math.min(week, plan.targets.weeks), total: plan.targets.weeks })} · {t("since {date}", { date: shortDate(plan.started_on) })}</p>
        <h2 className="font-display text-[26px] leading-tight">{plan.person.weightKg} {dir} {plan.targets.blockTargetKg} kg {t("by {date}", { date: shortDate(addDays(plan.started_on, plan.targets.weeks * 7)) })}</h2>
        {plan.person.targetKg && Math.abs(plan.targets.blockTargetKg - plan.person.targetKg) > 0.5 ? <p className="text-sm text-fg-muted">{t("The first block toward {kg} kg. The next is planned from how this one goes.", { kg: plan.person.targetKg })}</p> : null}
      </div>

      <section className="space-y-3 rounded-[22px] bg-accent p-4 text-accent-fg">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-85">{t("Every day")}</p>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            [t("Eat"), `${tg.kcal.toLocaleString()} kcal`, t("you burn about {n}", { n: tg.maintenance.toLocaleString() })],
            [t("Protein"), `${tg.protein} g`, t("keeps the muscle")],
            [t("Steps"), stepsNow.toLocaleString(), week < 8 && stepsNow < tg.steps ? t("this week, building to {n}", { n: tg.steps.toLocaleString() }) : t("a day")],
            [t("Active burn"), `${tg.burn} kcal`, t("walks, workouts, sport")],
          ].map(([a, b, c]) => (
            <div key={a} className="rounded-2xl bg-white/12 p-2.5">
              <p className="text-[12px] opacity-85">{a}</p>
              <p className="text-[20px] font-bold leading-tight">{b}</p>
              <p className="text-[11px] opacity-85">{c}</p>
            </div>
          ))}
        </div>
        <p className="text-[12px] opacity-90">{t("Water {l} L · sleep {h} h or more", { l: (tg.waterMl / 1000).toFixed(1), h: tg.sleepH })}</p>
      </section>
      {checkin ? <CheckinCard c={checkin} week={week} record={checkinRecord} ownerId={ownerId} canWrite={canWrite} t={t} /> : null}
      {canWrite ? <TweakTargets ownerId={ownerId} kcal={tg.kcal} protein={tg.protein} steps={stepsNow} floor={tg.floor} /> : null}

      {canWrite ? (
        <Card className="space-y-2">
          <h3 className="text-sm font-semibold">{t("Today is different?")}</h3>
          <DayModePicker ownerId={ownerId} date={today} mode={mode} showPeriod={plan.person.sex !== "male"} />
          <p className="text-xs text-fg-muted">{t("Today's targets and workout change on Today; tomorrow is back to normal.")}</p>
        </Card>
      ) : null}

      {meals ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">{t("Food today")}</h3>
            <span className="text-[12px] text-fg-muted">{t("about {k} kcal · {p} g protein", { k: meals.planned.kcal.toLocaleString(), p: meals.planned.protein })}</span>
          </div>
          <MealList slots={meals.slots} extras={meals.extras} ownerId={ownerId} date={today} canSwap={canWrite} canLog={canFood} />
          <p className="text-xs text-fg-muted">{t("Ate something else? Log it in Food as usual, and the meals still to come adjust to what's left.")}</p>
        </Card>
      ) : null}

      <Card className="space-y-1">
        <h3 className="mb-1 text-sm font-semibold">{t("Your week")}</h3>
        <ul className="divide-y divide-border">
          {plan.week.map((d) => (
            <li key={d.dow} className={d.dow === todayDow ? "-mx-2 rounded-xl bg-accent-soft/50 px-2" : ""}>
              <details className="group py-2.5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <span className="w-9 text-[13px] font-semibold text-fg-muted">{t(DAY_NAMES[d.dow])}</span>
                  <span className={`size-2.5 shrink-0 rounded-full ${d.kind === "strength" ? "bg-accent" : d.kind === "activity" ? "bg-orange" : d.kind === "walk" ? "bg-blue" : "bg-border"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium">{t(d.title)}</span>
                    <span className="block text-[12px] text-fg-muted">{d.minutes ? t("{n} min", { n: d.minutes }) : t("Recover: sleep well, a short walk is fine")}{d.exercises?.length ? ` · ${d.exercises.length} ${t("moves")}` : ""}</span>
                  </span>
                  {d.exercises?.length ? <span aria-hidden className="text-fg-muted transition-transform group-open:rotate-90">›</span> : null}
                </summary>
                {d.exercises?.length ? (
                  <ol className="mt-2 space-y-1 pl-12 text-[13px]">
                    {d.exercises.map((e) => <li key={e.id} className="flex justify-between gap-2"><span>{e.name}</span><span className="text-fg-muted">{e.sets} × {e.reps}</span></li>)}
                  </ol>
                ) : null}
              </details>
            </li>
          ))}
        </ul>
        <p className="pt-1 text-xs text-fg-muted">{t("Add weight when the last reps feel easy. Log sets in Strength.")} <Link href="/fitness/strength" className="text-accent underline">{t("Open Strength")}</Link></p>
      </Card>

      <section className="space-y-1 rounded-2xl bg-yellow/20 p-3.5">
        <h3 className="text-sm font-semibold">{t("Why these numbers")}</h3>
        <p className="text-[13px] text-fg-muted">
          {t("Your body uses about {bmr} kcal at rest and about {m} kcal on a normal day with your steps and workouts. Eating {k} kcal is a gap of about {gap} kcal a day, which is about {pace} kg a week. Never below {floor} kcal for you.", { bmr: plan.targets.bmr, m: tg.maintenance, k: tg.kcal, gap: Math.abs(tg.maintenance - tg.kcal), pace: plan.targets.paceKg, floor: tg.floor })}
        </p>
        {plan.targets.notes.map((n) => <p key={n} className="text-[13px] text-fg-muted">{n}</p>)}
        <p className="text-[12px] text-fg-muted">{t("Estimates, not medical advice. With a health condition, check the plan with your doctor.")}</p>
      </section>

      {canWrite ? (
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/body/plan?edit=1" className={buttonClass("primary", "md")}>{t("Change plan")}</Link>
          <StopPlan ownerId={ownerId} />
        </div>
      ) : null}
    </div>
  );
}
