import Link from "next/link";
import { effectiveTargets, loadPlan, planStepsToday, planWeekNo } from "@/lib/recomp";
import { TweakTargets } from "@/app/(app)/body/plan/plan-controls";
import { StepsTarget } from "./steps-target";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { addDays, todayIn } from "@/lib/dates";
import { Card } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { BodyGoalsForm } from "@/app/(app)/body/forms";
import { GoalsForm } from "@/app/(app)/food/goals/goals-form";
import { GoalsCard } from "@/app/(app)/fitness/goals-card";
import { personFacts } from "@/lib/ai/person-facts";
import { waterSettings } from "@/lib/today";
import { goalProgress, withLiftDays, type FitnessGoal } from "@/modules/fitness/goals";
import { WaterTarget } from "./water-target";
import type { BodyGoals, NutritionGoals, WorkoutLog } from "@/lib/types";

export const metadata = { title: "My targets" };

/** Every target in one place: weight, food, weekly workouts and water. Your own. */
export default async function TargetsPage() {
  const session = await getSession();
  const t = await getT(session);
  const me = session.userId;
  const today = todayIn(session.profile.timezone);
  const on = (k: string) => session.isModuleEnabled(k) && !session.isHiddenFor(k, me);
  const none = Promise.resolve({ data: null });
  const [facts, water, bg, fg, logs, lifts, plan, steps28] = await Promise.all([
    personFacts(session, me),
    waterSettings(session.supabase, me),
    on("body_recomp") ? session.supabase.from("body_goals").select("*").eq("owner_id", me).maybeSingle() : none,
    on("fitness") ? session.supabase.from("fitness_goals").select("*").eq("owner_id", me).eq("active", true).order("created_at") : none,
    on("fitness") ? session.supabase.from("workout_logs").select("*").eq("owner_id", me).gte("performed_on", addDays(today, -84)) : none,
    on("fitness") ? session.supabase.from("strength_sets").select("performed_on").eq("owner_id", me).gte("performed_on", addDays(today, -84)) : none,
    on("body_recomp") ? loadPlan(session, me) : Promise.resolve(null),
    on("wearables") ? session.supabase.from("wearable_daily").select("steps").eq("owner_id", me).gte("day", addDays(today, -28)).gt("steps", 300) : none,
  ]);
  // A body plan sets calories, protein and steps; Targets shows its numbers and edits go to the plan.
  const tg = plan ? effectiveTargets(plan) : null;
  const planSteps = plan ? planStepsToday(plan, today) : null;
  const ownSteps = session.profile.steps_target ?? null;
  const stepTarget = planSteps ?? ownSteps;
  const stepVals = ((steps28.data ?? []) as { steps: number }[]).map((r) => r.steps);
  const avgSteps = stepVals.length >= 5 ? Math.round(stepVals.reduce((a, b) => a + b, 0) / stepVals.length) : null;
  const planSessions = plan ? plan.week.filter((d) => d.kind === "strength" || d.kind === "activity").length : 0;
  const goals = bg.data as BodyGoals | null;
  const nutrition = facts.nutrition as NutritionGoals | null;
  const goalLogs = withLiftDays((logs.data ?? []) as WorkoutLog[], ((lifts.data ?? []) as { performed_on: string }[]).map((r) => r.performed_on));
  const weekly = ((fg.data ?? []) as FitnessGoal[]).map((x) => ({ id: x.id, kind: x.kind, times_per_week: x.times_per_week, min_minutes: x.min_minutes, progress: goalProgress(x, goalLogs, today) }));
  const sessionsWeek = weekly.length ? weekly.reduce((a, g) => a + g.times_per_week, 0) : planSessions;
  const protein = tg?.protein ?? nutrition?.protein_g ?? null;
  const chips = [
    ...(on("body_recomp") ? [{ tone: "green" as const, value: goals?.target_weight_kg ? `${Number(goals.target_weight_kg)}` : "–", label: t("kg goal") }] : []),
    ...(on("food_diary") || tg ? [{ tone: "orange" as const, value: protein ? `${protein}` : "–", label: t("g protein") }] : []),
    ...(on("wearables") || planSteps ? [{ tone: "yellow" as const, value: stepTarget ? `${(stepTarget / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}k` : "–", label: t("steps") }] : []),
    // Workouts a week only when something sets them (weekly goals, or the plan's sessions): no "–" chip.
    ...(on("fitness") && sessionsWeek ? [{ tone: "blue" as const, value: `${sessionsWeek}×`, label: t("a week") }] : []),
    { tone: "lilac" as const, value: (water.target / 1000).toLocaleString("en-IN"), label: t("L water") },
  ];
  const foodMismatch = Boolean(tg && nutrition?.calories && nutrition.calories !== tg.kcal);
  return (
    <div className="space-y-4">
      <ScreenHero title={t("My targets")} subtitle={t("Everything you're aiming for, in one place. Change any of it here.")} compact />
      <StatChips items={chips} />
      {on("body_recomp") ? (
        <section id="weight" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Weight and body fat")}</h2>
          <BodyGoalsForm ownerId={me} goals={goals} current={facts.weight} />
        </section>
      ) : null}
      {on("food_diary") ? (
        <section id="food" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Calories and protein")}</h2>
          {plan && tg ? (
            <Card className="space-y-2 !bg-accent-soft/60">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[13px] font-semibold">{t("From your body plan")} <span className="font-normal text-fg-muted">· {t("week {n}", { n: Math.min(planWeekNo(plan, today), plan.targets.weeks) })}</span></p>
                <Link href="/body/plan" className="text-[13px] font-medium text-accent">{t("Plan")} →</Link>
              </div>
              <p className="font-display text-[22px] leading-tight tabular-nums">{tg.kcal.toLocaleString("en-IN")} kcal · {tg.protein} g {t("protein")}{planSteps ? ` · ${planSteps.toLocaleString("en-IN")} ${t("steps")}` : ""}</p>
              <p className="text-[12px] text-fg-muted">{t("Your body plan sets these and its weekly check-in adjusts them. Change them here or in the form below and the plan follows.")}</p>
              {foodMismatch ? <p className="text-[12px] font-medium text-danger">{t("Your food targets below still say {n} kcal. Save the plan's numbers to line them up.", { n: nutrition!.calories!.toLocaleString("en-IN") })}</p> : null}
              <TweakTargets ownerId={me} kcal={tg.kcal} protein={tg.protein} steps={planSteps ?? tg.steps} floor={tg.floor} />
            </Card>
          ) : null}
          <Card><GoalsForm ownerId={me} goals={nutrition} canWrite maintenance={facts.maintenance} weight={facts.weight} defaultUseHealth={session.profile.ai_use_medical_history} /></Card>
        </section>
      ) : null}
      {on("fitness") ? (
        <section id="workouts" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Workouts each week")}</h2>
          <GoalsCard ownerId={me} today={today} goals={weekly} canWrite isSelf />
        </section>
      ) : null}
      {on("wearables") || planSteps ? (
        <section id="steps" className="scroll-mt-20 space-y-1.5">
          <h2 className="text-[13px] font-semibold">{t("Steps")}</h2>
          {plan && planSteps ? (
            <Card className="space-y-1">
              <p className="font-display text-[22px] tabular-nums">{planSteps.toLocaleString("en-IN")} <span className="font-sans text-[13px] font-normal text-fg-muted">{t("steps a day this week")}</span></p>
              <p className="text-[12px] text-fg-muted">{planSteps < (tg?.steps ?? 0) ? t("Set by your body plan: it rises each week up to {n}.", { n: tg!.steps.toLocaleString("en-IN") }) : t("Set by your body plan. Change it with Adjust numbers above.")}</p>
            </Card>
          ) : (
            <Card><StepsTarget current={ownSteps} average={avgSteps} /></Card>
          )}
        </section>
      ) : null}
      <section id="water" className="scroll-mt-20 space-y-1.5">
        <h2 className="text-[13px] font-semibold">{t("Water")}</h2>
        <Card><WaterTarget current={water.target} weight={facts.weight} /></Card>
        <p className="px-1 text-[12px] text-fg-muted"><Link href="/settings/notifications" className="underline">{t("Water reminders and hours are in Notifications")}</Link></p>
      </section>
    </div>
  );
}
