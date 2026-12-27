import Link from "next/link";
import { plannedSets, sessionMuscles } from "@/modules/body/training";
import { MUSCLE_LABEL, type Muscle } from "@/modules/body/muscles";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { buttonClass, Card, EmptyState } from "@/components/ui";
import { todayIn, shortDate, addDays } from "@/lib/dates";
import { dowOf, effectiveTargets, loadPlan, planCheckin, planPerson, planWeekNo, planDayOn, foodRulesOn } from "@/lib/recomp";
import { MODE_LABEL, stepsForWeek, strengthDays } from "@/modules/recomp/plan";
import { CheckinCard } from "@/components/today/checkin-card";
import type { Cuisine, Diet } from "@/modules/recomp/meals";
import { PlanSetupForm } from "./setup-form";
import { MoveSession, StopPlan, TweakTargets } from "./plan-controls";

export const metadata = { title: "Body plan" };

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIME_LABEL = { morning: "Morning", lunch: "Around lunch", evening: "Evening", any: "Any time" } as const;
const WHERE_LABEL = { gym: "Gym", home: "Home", outdoors: "Outdoors", classes: "Classes" } as const;
const DIET_LABEL = { vegetarian: "Vegetarian", eggetarian: "Vegetarian + eggs", non_vegetarian: "Non-veg", pescatarian: "Fish and eggs", vegan: "Vegan", jain: "Jain", any: "Anything" } as const;
const CUISINE_LABEL = { north: "North Indian", south: "South Indian", west: "Maharashtrian / Gujarati", any: "Any" } as const;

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

  // ?edit=1 changes everything; ?edit=schedule (you, training, food) just that part.
  const only = (["you", "schedule", "training", "food"] as const).find((x) => x === edit) ?? null;
  if (!plan || edit) {
    if (!canWrite) return <EmptyState title={t("No plan yet")}>{t("They haven't made a body plan.")}</EmptyState>;
    const { known: _k, ...p } = person;
    return (
      <div className="space-y-3">
        <div className="space-y-1 px-1">
          <h2 className="font-display text-[24px] leading-tight">{!plan ? t("What do you have to work with?") : only === "schedule" ? t("Days and times") : only === "training" ? t("Where and how you train") : only === "food" ? t("What you eat") : only === "you" ? t("You and your goal") : t("Change your plan")}</h2>
          <p className="text-sm text-fg-muted">{t("The plan only uses what you choose here: your numbers, where you train, your time and what you enjoy. Change it any time.")}</p>
        </div>
        <PlanSetupForm only={plan ? only : null} ownerId={ownerId} initialSetup={plan ? { ...plan.setup, diet: plan.setup.diet ?? foodDiet, cuisines: plan.setup.cuisines ?? foodCuisines, trainDays: plan.setup.trainDays ?? plan.week.filter((d) => d.kind === "strength").map((d) => d.dow) } : null} foodDefaults={{ diet: foodDiet, cuisines: foodCuisines }} initialPerson={plan ? { ...plan.person, weightKg: p.weightKg || plan.person.weightKg, targetKg: p.targetKg ?? plan.person.targetKg } : p} canFood={canFood} />
        {plan ? <Link href="/body/plan" className="block text-center text-sm text-fg-muted underline">{t("Cancel")}</Link> : null}
      </div>
    );
  }

  const tg = effectiveTargets(plan);
  const week = planWeekNo(plan, today);
  const stepsNow = plan.overrides.steps ?? stepsForWeek(tg, week);
  const dir = plan.setup.goal === "gain" ? "→" : "→";
  const checkin = await planCheckin(session, plan, today);
  const checkinRecord = plan.checkins?.find((x) => x.week === week) ?? null;
  // The next seven days from today, with any "today is different" applied, and the muscles each session works.
  const coming = Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((date) => {
    const m = plan.day_modes?.[date] ?? null;
    const w = planDayOn(plan, date, m).workout;
    return { date, w, mode: m, muscles: sessionMuscles(w.exercises).main.slice(0, 4), food: foodRulesOn(plan, date) };
  });
  const planned = plannedSets(coming.map((c) => c.w));
  const gymOnly = plan.setup.where.includes("gym") && !plan.setup.where.includes("home");
  const closedDays = new Set(plan.setup.closedDays ?? []);
  const weekSets = (["chest", "upper_back", "lats", "shoulders", "quads", "hamstrings", "glutes", "calves"] as Muscle[]).map((m) => [m, planned[m]] as const);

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

      <p className="px-1 text-[13px] text-fg-muted">{t("Today's meals, \"today is different\" and the session are on")} <Link href="/my-body" className="font-medium text-accent">{t("Body → Today")}</Link>.</p>

      <Card className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{t("Your coming week")}</h3>
          <span className="text-[12px] text-fg-muted">{t("{n} sessions", { n: coming.filter((c) => c.w.kind === "strength" || c.w.kind === "activity").length })}</span>
        </div>
        <ul className="divide-y divide-border">
          {coming.map(({ date, w, mode: m, muscles, food }) => (
            <li key={date} className={date === today ? "-mx-2 rounded-xl bg-accent-soft/50 px-2" : ""}>
              <details className="group py-2.5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-start gap-3">
                  <span className="w-10 shrink-0 text-center leading-tight"><span className="block text-[12px] text-fg-muted">{date === today ? t("Today") : t(DAY_NAMES[dowOf(date)])}</span><span className="font-display block text-[18px] tabular-nums">{Number(date.slice(8))}</span></span>
                  <span className={`mt-1.5 h-9 w-1 shrink-0 rounded-full ${w.kind === "strength" ? "bg-accent" : w.kind === "activity" ? "bg-orange" : w.kind === "walk" ? "bg-blue" : "bg-border"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium">{t(w.title)}{w.minutes ? <span className="font-normal text-fg-muted"> · {t("{n} min", { n: w.minutes })}</span> : null}</span>
                    {muscles.length ? <span className="mt-1 flex flex-wrap gap-1">{muscles.map((x) => <span key={x} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11.5px]">{t(MUSCLE_LABEL[x])}</span>)}</span> : <span className="block text-[12px] text-fg-muted">{w.kind === "rest" ? t("Recover: sleep well, a short walk is fine") : null}</span>}
                    {m && m !== "drinks" ? <span className="mt-1 block text-[12px] text-fg-muted">{t(MODE_LABEL[m])}</span> : null}
                    {food.rule || food.drinks ? (
                      <span className="mt-1 flex flex-wrap gap-1 text-[11.5px]">
                        {food.rule === "veg" ? <span className="rounded-full bg-green/15 px-2 py-0.5">{t("No non-veg")}</span> : null}
                        {food.rule === "fast" ? <span className="rounded-full bg-yellow/25 px-2 py-0.5">{t("Fasting")}</span> : null}
                        {food.drinks ? <span className="rounded-full bg-lilac/30 px-2 py-0.5">{t("Drinks · about {k} kcal", { k: food.drinks * 150 })}</span> : null}
                      </span>
                    ) : null}
                  </span>
                  <span aria-hidden className="mt-1 text-fg-muted transition-transform group-open:rotate-90">›</span>
                </summary>
                {w.exercises?.length ? (
                  <ol className="mt-2 space-y-1 pl-16 text-[13px]">
                    {w.exercises.map((e) => <li key={e.id} className="flex justify-between gap-2"><span>{e.name}</span><span className="text-fg-muted">{e.sets} × {e.reps}</span></li>)}
                  </ol>
                ) : null}
                {canWrite ? (
                  <div className="mt-2 pl-16">
                    <MoveSession ownerId={ownerId} date={date} label={t(w.title)} options={coming.filter((c) => c.date !== date).map((c) => ({ date: c.date, label: `${c.date === today ? t("Today") : t(DAY_NAMES[dowOf(c.date)])} ${Number(c.date.slice(8))} · ${t(c.w.title)}`, closed: gymOnly && w.kind === "strength" && closedDays.has(dowOf(c.date)) }))} />
                  </div>
                ) : null}
              </details>
            </li>
          ))}
        </ul>
        <div className="space-y-1.5 border-t border-border pt-2">
          <p className="text-[12px] font-semibold text-fg-muted">{t("Muscles the week will hit")}</p>
          <div className="flex flex-wrap gap-1.5">
            {weekSets.map(([m, n]) => <span key={m} className={`rounded-full px-2.5 py-1 text-[12px] tabular-nums ${n >= 10 ? "bg-green/20" : n >= 6 ? "bg-surface-2" : "bg-danger/15 text-danger"}`}>{t(MUSCLE_LABEL[m])} {Math.round(n)}</span>)}
          </div>
          <p className="text-xs text-fg-muted">{t("Planned hard sets; 10–20 a week grows muscle. Today's weights and last time's are on Body → Today.")}</p>
        </div>
      </Card>

      <Card className="space-y-1">
        <h3 className="mb-1 text-sm font-semibold">{t("Your setup")}</h3>
        <ul className="divide-y divide-border text-[13px]">
          {([
            ["you", t("You and your goal"), `${plan.person.weightKg} → ${plan.person.targetKg ?? plan.targets.blockTargetKg} kg · ${t("{n} kg a week", { n: plan.targets.paceKg })}`],
            ["schedule", t("Days and times"), [strengthDays(plan.setup).map((d) => t(DAY_NAMES[d])).join(", "), plan.setup.closedDays?.length && plan.setup.where.includes("gym") ? t("gym closed {days}", { days: plan.setup.closedDays.map((d) => t(DAY_NAMES[d])).join(", ") }) : null, plan.setup.time && plan.setup.time !== "any" ? t(TIME_LABEL[plan.setup.time]) : null, t("{n} min", { n: plan.setup.minutes })].filter(Boolean).join(" · ")],
            ["training", t("Where and how you train"), [plan.setup.where.map((x) => t(WHERE_LABEL[x])).join(", "), plan.setup.limits.length ? t("go easy on {x}", { x: plan.setup.limits.join(", ") }) : null].filter(Boolean).join(" · ")],
            ["food", t("What you eat"), [t(DIET_LABEL[plan.setup.diet ?? "any"]), ...(plan.setup.cuisines ?? []).map((c) => t(CUISINE_LABEL[c])), plan.setup.vegDays?.length ? t("no non-veg {days}", { days: plan.setup.vegDays.map((d) => t(DAY_NAMES[d])).join(", ") }) : null, plan.setup.fastDays?.length ? t("fasting {days}", { days: plan.setup.fastDays.map((d) => t(DAY_NAMES[d])).join(", ") }) : null, plan.setup.drinkDays?.length ? t("drinks {days}", { days: plan.setup.drinkDays.map((d) => t(DAY_NAMES[d])).join(", ") }) : null].filter(Boolean).join(" · ")],
          ] as const).map(([part, title, value]) => (
            <li key={part} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1"><span className="block font-medium">{title}</span><span className="block truncate text-[12px] text-fg-muted">{value}</span></span>
              {canWrite ? <Link href={`/body/plan?edit=${part}`} className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-medium">{t("Edit")}</Link> : null}
            </li>
          ))}
        </ul>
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
