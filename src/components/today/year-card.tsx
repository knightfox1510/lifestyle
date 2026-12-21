import Link from "next/link";
import { Mountain, Timer } from "lucide-react";
import { Card, CountUp } from "@/components/ui";
import { GoalMountain } from "@/components/goals/mountain";
import { NextSteps, type NextStep } from "@/components/goals/next-tick";

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * Today's hero for the year: how far up you are, the one step to take next,
 * and how today's plan and focus time are going. Everything links on to Plan.
 */
export function YearCard({ pct, active, step, writable, tasks, focusMin, t }: {
  pct: number;
  active: number;
  step: NextStep | null;
  writable: boolean;
  tasks: { done: number; total: number };
  focusMin: number;
  t: T;
}) {
  return (
    <Card className="overflow-hidden !p-0" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface) 70%)" }}>
      <Link href="/plan" className="pressable flex items-end justify-between gap-2 pl-4 sm:pl-5" aria-label={t("Open your plan")}>
        <div className="pb-4">
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Your year")}</p>
          <p className="text-[34px] font-semibold leading-none tracking-[-0.04em] tabular"><CountUp n={pct} />%</p>
          <p className="mt-1 text-[12px] text-fg-muted">{active === 1 ? t("1 active goal") : t("{n} active goals", { n: active })}</p>
        </div>
        <GoalMountain
          pct={pct}
          label={t("{n}% of the way up across your goals", { n: pct })}
          className="block w-[62%] shrink-0 [mask-image:linear-gradient(90deg,transparent,#000_18%)]"
        />
      </Link>
      <div className="space-y-3 p-4 pt-3 sm:p-5 sm:pt-3">
        {step ? <NextSteps steps={[step]} canWrite={writable} /> : <p className="text-sm text-fg-muted">{t("No open steps. Add one to a goal, or pick a new goal.")}</p>}
        <div className="flex flex-wrap gap-2 text-[13px]">
          <Link href="/plan/tasks" className="pressable inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 shadow-[0_0_0_1px_var(--border)]">
            <Mountain className="size-3.5 text-accent" aria-hidden />
            {tasks.total === 0 ? t("Plan your day") : t("{done} of {total} tasks today", { done: tasks.done, total: tasks.total })}
          </Link>
          <Link href="/plan/focus" className="pressable inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 shadow-[0_0_0_1px_var(--border)]">
            <Timer className="size-3.5 text-sun" aria-hidden />
            {focusMin > 0 ? t("{n} min focused", { n: focusMin }) : t("Start focus")}
          </Link>
        </div>
      </div>
    </Card>
  );
}
