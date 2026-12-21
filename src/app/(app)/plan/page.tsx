import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Badge, Card, EmptyState } from "@/components/ui";
import { GoalMountain } from "@/components/goals/mountain";
import { Roadmap } from "@/components/goals/roadmap";
import { NextSteps, type NextStep } from "@/components/goals/next-tick";
import { AddGoalForm } from "@/components/goals/add-goal";
import { AREA_BY_KEY, GOAL_AREAS, dueLabel, goalProgress, nextMilestones, overallProgress, pace } from "@/modules/goals/logic";

export const metadata = { title: "Plan" };

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const { year: yParam } = await searchParams;
  const thisYear = Number(today.slice(0, 4));
  const year = typeof yParam === "string" && /^\d{4}$/.test(yParam) ? Math.min(Math.max(Number(yParam), thisYear - 2), thisYear + 5) : thisYear;
  const isSelf = session.subject.user_id === session.userId;

  const all = await loadGoals(session);
  const live = all.filter((g) => g.goal.status !== "paused");
  const overall = overallProgress(all);
  const next = nextMilestones(all, today, 4);
  const steps: NextStep[] = next.map((n) => ({
    id: n.milestone.id,
    title: n.milestone.title,
    goalId: n.goal.id,
    goalTitle: n.goal.title,
    color: AREA_BY_KEY[n.goal.area].color,
    due: dueLabel(n.inDays, n.milestone.due_date, locale),
    overdue: n.inDays !== null && n.inDays < 0,
  }));
  const writable = new Map(all.map((g) => [g.goal.id, g.canWrite]));

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden !p-0" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <GoalMountain pct={overall.pct} label={t("{n}% of the way up across your goals", { n: overall.pct })} />
        <div className="flex items-end justify-between gap-3 px-4 pb-4 sm:px-5">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Across your goals")}</p>
            <p className="text-[34px] font-semibold leading-none tracking-[-0.04em] tabular">{overall.pct}%</p>
          </div>
          <p className="text-right text-[13px] text-fg-muted">
            {all.length === 0 ? t("No goals yet") : t("{active} active · {done} done", { active: overall.active, done: overall.done })}
          </p>
        </div>
      </Card>

      <Link href="/plan/focus" className="pressable flex items-center justify-between rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
        <span>
          <span className="block font-medium">{t("Focus timer")}</span>
          <span className="block text-[13px] text-fg-muted">{t("Climb the summit while you work on a goal.")}</span>
        </span>
        <ChevronRight className="size-4 text-fg-muted" aria-hidden />
      </Link>

      {steps.length ? (
        <Card className="space-y-3">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Next steps")}</h2>
          <NextSteps steps={steps} canWrite={steps.every((s) => writable.get(s.goalId) ?? true)} />
        </Card>
      ) : null}

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Your {year}", { year })}</h2>
          <div className="flex items-center gap-1 text-fg-muted">
            <Link href={`/plan?year=${year - 1}`} scroll={false} aria-label={t("Previous year")} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden /></Link>
            <Link href={`/plan?year=${year + 1}`} scroll={false} aria-label={t("Next year")} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface-2"><ChevronRight className="size-4" aria-hidden /></Link>
          </div>
        </div>
        <Roadmap rows={live} year={year} today={today} t={t} />
      </Card>

      {all.length === 0 ? (
        <EmptyState title={t("What do you want this year?")}>{t("Start with one goal that matters. Give it a finish line and a few steps, and it shows up here, on Today, and on your roadmap.")}</EmptyState>
      ) : (
        GOAL_AREAS.map((a) => {
          const list = all.filter((g) => g.goal.area === a.key);
          if (!list.length) return null;
          return (
            <section key={a.key} className="space-y-2">
              <h2 className="flex items-center gap-2 px-1 text-[13px] font-medium uppercase tracking-[0.08em]" style={{ color: a.color }}>
                <span aria-hidden>{a.emoji}</span> {t(a.label)}
              </h2>
              <ul className="space-y-2">
                {list.map(({ goal, milestones }) => {
                  const pr = goalProgress(goal, milestones);
                  const pc = pace(goal, pr, today);
                  return (
                    <li key={goal.id}>
                      <Link href={`/plan/${goal.id}`} className="pressable block rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">{goal.title}</p>
                          <span className="flex items-center gap-1.5">
                            {goal.scope === "household" ? <Badge tone="accent">{t("Shared")}</Badge> : null}
                            {goal.status === "done" ? <Badge tone="accent">{t("Done")}</Badge> : null}
                            {goal.status === "paused" ? <Badge>{t("Paused")}</Badge> : null}
                            {pc === "ahead" ? <Badge tone="accent">{t("Ahead")}</Badge> : pc === "behind" ? <Badge tone="warn">{t("Behind")}</Badge> : null}
                            <span className="text-[13px] tabular text-fg-muted">{pr.done}/{pr.total}</span>
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pr.pct}%`, background: a.color }} /></div>
                        {goal.due_date ? <p className="mt-1.5 text-[12px] text-fg-muted">{t("Finish line {date}", { date: new Date(`${goal.due_date}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) })}</p> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {isSelf ? <AddGoalForm canShare={session.members.length > 1} /> : null}
    </div>
  );
}
