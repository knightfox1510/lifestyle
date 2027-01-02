import Link from "next/link";
import { buttonClass } from "@/components/ui";
import type { getT } from "@/lib/i18n/server";
import { type BodyPlan, planMeals, planWeekNo, planDayOn, foodRulesOn } from "@/lib/recomp";
import { MealList } from "@/app/(app)/body/plan/meal-list";
import type { Slot } from "@/modules/recomp/meals";
import { MODE_LABEL } from "@/modules/recomp/plan";
import { ClearDayMode, DayModePicker, TakeItEasy } from "@/app/(app)/body/plan/plan-controls";

type T = Awaited<ReturnType<typeof getT>>;
type Now = { minute?: number; today: string; kcal: number | null; protein: number | null; steps: number | null; burn: number | null; bySlot: Partial<Record<Slot, { kcal: number; protein: number }>> | null };

/**
 * The body plan on Today, while it's active: today's workout, and calories, protein, steps and burn so far against
 * today's targets, each saying what closes the gap. "Today is different?" adjusts the day (eating out, travel…).
 */
export function PlanTodayCard({ plan, now, ownerId, canWrite, canLogFood, t, tuck = false, ready = null, bars = true, workout = true, top = null }: { plan: BodyPlan; now: Now; ownerId: string; canWrite: boolean; canLogFood: boolean; t: T; tuck?: boolean; /** Readiness from last night, with what pulled it down. */ ready?: { score: number; word: string; reason: string | null } | null; /** Calories, protein and steps bars (off where the screen shows them already). */ bars?: boolean; /** Today's session row (off where a session card shows it). */ workout?: boolean; /** Shown first inside the card (the day's calories on the Body screen). */ top?: React.ReactNode }) {
  const week = planWeekNo(plan, now.today);
  const mode = plan.day_modes?.[now.today] ?? null;
  const day = planDayOn(plan, now.today, mode);
  const steps = mode ? day.steps : plan.overrides.steps ?? day.steps;
  const bar = (label: string, have: number | null, target: number, unit: string, hint: (left: number) => string, color: string) => {
    const pct = have === null || target <= 0 ? 0 : Math.min(100, Math.round((have / target) * 100));
    return (
      <div key={label} className="space-y-1">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-semibold">{label}</span>
          <span className="tabular-nums text-fg-muted">{have === null ? `${target.toLocaleString()} ${unit}` : `${have.toLocaleString()} / ${target.toLocaleString()} ${unit}`}</span>
        </div>
        <div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full" style={{ width: `${pct}%`, background: color }} /></div>
        <p className="text-[12px] text-fg-muted">{have === null ? t("Not tracked today") : hint(target - have)}</p>
      </div>
    );
  };
  const w = day.workout;
  const food = foodRulesOn(plan, now.today);
  const meals = mode === "unwell" ? null : planMeals(plan, now.today, { kcal: day.kcal, protein: day.protein, training: w.kind === "strength", eatingOut: mode === "eating_out" || mode === "party" }, now.bySlot);
  return (
    <section aria-label={t("Your plan today")} className={`relative z-10 space-y-3 rounded-[22px] bg-surface p-4 shadow-[0_6px_20px_rgba(60,40,20,.10),0_0_0_1px_var(--border)] ${tuck ? "-mt-12" : ""}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t("Your plan today")} <span className="text-[13px] font-normal text-fg-muted">· {t("week {n}", { n: Math.min(week, plan.targets.weeks) })}</span></h2>
        <Link href="/body/plan" className="text-[13px] font-medium text-accent">{t("Plan")} →</Link>
      </div>

      {top}

      {ready ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <Link href="/wearables" className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: ready.score >= 70 ? "var(--green)" : ready.score >= 50 ? "var(--yellow)" : "var(--orange)" }} />
            <span className="font-semibold">{t("Readiness")} {ready.score}</span>
            <span className="truncate text-fg-muted">· {ready.reason ?? ready.word}</span>
          </Link>
          {canWrite && !mode && ready.score < 60 && (day.workout.kind === "strength" || day.workout.kind === "activity") ? <TakeItEasy ownerId={ownerId} date={now.today} /> : null}
        </div>
      ) : null}
      {mode ? (
        <div className="space-y-1 rounded-2xl bg-yellow/25 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold">{t(MODE_LABEL[mode])}</p>
            {canWrite ? <ClearDayMode ownerId={ownerId} date={now.today} /> : null}
          </div>
          <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-fg-muted">{day.tips.map((x) => <li key={x}>{t(x)}</li>)}</ul>
        </div>
      ) : null}

      {workout ? <div className="flex items-center gap-3 rounded-2xl bg-accent-soft/60 p-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{w.kind === "rest" ? t("Rest day") : t(w.title)}</p>
          <p className="truncate text-[12px] text-fg-muted">
            {w.kind === "rest" ? t("Recover: sleep well, a short walk is fine") : `${t("{n} min", { n: w.minutes })}${w.exercises?.length ? ` · ${w.exercises.slice(0, 3).map((e) => e.name).join(", ")}${w.exercises.length > 3 ? ` +${w.exercises.length - 3}` : ""}` : ""}`}
          </p>
        </div>
        {w.kind === "strength" ? <Link href="/my-body/workout" className={buttonClass("primary", "sm")}>{t("Start workout")}</Link> : w.kind !== "rest" ? <Link href="/fitness" className={buttonClass("secondary", "sm")}>{t("Log it")}</Link> : null}
      </div> : null}

      {meals && (food.rule || meals.drinksKcal) ? (
        <p className="rounded-xl bg-surface-2/70 px-3 py-2 text-[12.5px]">
          {food.rule === "veg" ? t("No non-veg today: the meals are vegetarian.") : food.rule === "fast" ? t("Fasting today: vrat meals, no grains or pulses.") : null}
          {food.rule && meals.drinksKcal ? " " : null}
          {meals.drinksKcal ? t("Drinks tonight: about {k} kcal set aside from the meals ({n} drinks). Water between each one, and a walk after dinner.", { k: meals.drinksKcal, n: food.drinks }) : null}
        </p>
      ) : null}
      {meals ? <MealList slots={meals.slots} extras={meals.extras} ownerId={ownerId} date={now.today} canSwap={canWrite} canLog={canLogFood} compact now={now.minute} /> : null}

      {bars ? <div className="space-y-2.5">
        {bar(t("Calories"), now.kcal, day.kcal, "kcal", (left) => (left >= 0 ? t("{n} kcal left today", { n: left.toLocaleString() }) : t("{n} kcal over: a lighter next meal and a walk even it out", { n: (-left).toLocaleString() })), "var(--orange)")}
        {bar(t("Protein"), now.protein, day.protein, "g", (left) => (left > 0 ? t("{n} g to go: curd, paneer, eggs, dal or a shake", { n: left }) : t("Protein done for today")), "var(--accent)")}
        {steps > 0 ? bar(t("Steps"), now.steps, steps, "", (left) => (left > 0 ? t("{n} to go: about a {m}-minute walk", { n: left.toLocaleString(), m: Math.max(5, Math.round(left / 100)) }) : t("Steps done")), "var(--blue)") : null}
      </div> : null}

      {canWrite ? (
        <details className="group [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-medium text-fg-muted">
            {mode ? t("Change today") : t("Today is different?")}
            <span aria-hidden className="transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="pt-2"><DayModePicker ownerId={ownerId} date={now.today} mode={mode} showPeriod={plan.person.sex !== "male"} /></div>
        </details>
      ) : null}
    </section>
  );
}
