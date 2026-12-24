import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Badge, Card, EmptyState } from "@/components/ui";
import { GoalMountain } from "@/components/goals/mountain";
import { Roadmap } from "@/components/goals/roadmap";
import { InkCard } from "@/components/blocks";
import { NextSteps, type NextStep } from "@/components/goals/next-tick";
import { AddGoalForm } from "@/components/goals/add-goal";
import { measuredContext, measuredGoals } from "@/lib/measured-goals";
import { detectMeasured } from "@/modules/goals/measured";
import { Gauge } from "lucide-react";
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

  const [all, measured] = await Promise.all([loadGoals(session), isSelf ? measuredGoals(session, today, t) : Promise.resolve({ items: [], missingWeight: false, currentWeight: null })]);
  const ctx = isSelf ? await measuredContext(session, measured.currentWeight) : null;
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

      {steps.length ? (
        <InkCard kicker={t("Next milestones")}>
          <NextSteps steps={steps} canWrite={steps.every((s) => writable.get(s.goalId) ?? true)} />
        </InkCard>
      ) : null}

      <Card className="overflow-hidden !p-0" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <GoalMountain pct={overall.pct} label={t("{n}% of the way up across your goals", { n: overall.pct })} />
        <div className="flex items-end justify-between gap-3 px-4 pb-4 sm:px-5">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Across your goals")}</p>
            <p className="text-[34px] font-display leading-none tracking-[-0.04em] tabular">{overall.pct}%</p>
          </div>
          <p className="text-right text-[13px] text-fg-muted">
            {all.length === 0 ? t("No goals yet") : t("{active} active · {done} done", { active: overall.active, done: overall.done })}
          </p>
        </div>
      </Card>


      {all.length === 0 && !measured.items.length ? (
        <EmptyState title={t("What do you want this year?")}>{t("Start with one goal that matters. Give it a finish line and a few steps, and it shows up here, on Today, and on your roadmap.")}</EmptyState>
      ) : (
        GOAL_AREAS.map((a) => {
          const list = all.filter((g) => g.goal.area === a.key);
          // Health also lists what the app measures for you (weight goal, workouts a week, protein), so every goal is here.
          const auto = a.key === "health" ? measured.items : [];
          const offerWeight = a.key === "health" && measured.missingWeight && !list.some((g) => detectMeasured(g.goal.title)?.kind === "weight");
          if (!list.length && !auto.length) return null;
          return (
            <section key={a.key} className="space-y-2">
              <h2 className="flex items-center gap-2 px-1 text-[13px] font-medium uppercase tracking-[0.08em]" style={{ color: a.color }}>
                <span aria-hidden>{a.emoji}</span> {t(a.label)}
              </h2>
              <ul className="space-y-2">
                {auto.map((m) => (
                  <li key={m.key}>
                    <div className="rounded-[22px] p-4 shadow-[0_0_0_1px_var(--border)]" style={{ background: `color-mix(in oklab, ${a.color} 13%, var(--surface))` }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={m.href} className="font-display text-[18px] leading-tight tracking-[-0.02em] hover:underline">{m.title}</Link>
                        <span className="flex items-center gap-1.5">
                          <Badge tone="accent"><Gauge className="mr-1 inline size-3" aria-hidden />{t("Measured")}</Badge>
                          {m.status === "behind" ? <Badge tone="warn">{t("Behind")}</Badge> : null}
                          <span className="text-[13px] tabular text-fg-muted">{m.pct}%</span>
                        </span>
                      </div>
                      <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-surface/70" aria-hidden><div className="h-full rounded-full" style={{ width: `${m.pct}%`, background: a.color }} /></div>
                      <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-fg-muted">
                        <span>{m.detail} · {t("updates by itself")}</span>
                        <Link href={m.edit} className="font-medium text-fg underline">{t("Change target")}</Link>
                      </p>
                    </div>
                  </li>
                ))}
                {list.map(({ goal, milestones }) => {
                  const pr = goalProgress(goal, milestones);
                  const pc = pace(goal, pr, today);
                  return (
                    <li key={goal.id}>
                      <Link href={`/plan/${goal.id}`} className="pressable card-lift block rounded-[22px] p-4 shadow-[0_0_0_1px_var(--border)]" style={{ background: `color-mix(in oklab, ${a.color} 13%, var(--surface))` }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-display text-[18px] leading-tight tracking-[-0.02em]">{goal.title}</p>
                          <span className="flex items-center gap-1.5">
                            {goal.scope === "household" ? <Badge tone="accent">{t("Shared")}</Badge> : null}
                            {goal.status === "done" ? <Badge tone="accent">{t("Done")}</Badge> : null}
                            {goal.status === "paused" ? <Badge>{t("Paused")}</Badge> : null}
                            {pc === "ahead" ? <Badge tone="accent">{t("Ahead")}</Badge> : pc === "behind" ? <Badge tone="warn">{t("Behind")}</Badge> : null}
                            <span className="text-[13px] tabular text-fg-muted">{pr.done}/{pr.total}</span>
                          </span>
                        </div>
                        <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-surface/70" aria-hidden><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pr.pct}%`, background: a.color }} /></div>
                        {goal.due_date ? <p className="mt-1.5 text-[12px] text-fg-muted">{t("Finish line {date}", { date: new Date(`${goal.due_date}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) })}</p> : null}
                        {/* A hand-ticked goal the app could measure ("Lose 6 kg"): point at the fix on its page. */}
                        {isSelf && goal.owner_id === session.userId && detectMeasured(goal.title) && detectMeasured(goal.title)!.kind !== "sleep" ? (
                          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-2.5 py-1 text-[12px] font-medium text-accent"><Gauge className="size-3.5" aria-hidden />{detectMeasured(goal.title)!.kind === "weight" && ctx?.weightGoal ? t("Your weight goal already tracks this") : t("Ticked by hand: let Daybeat track this")} →</p>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {offerWeight ? (
                <Link href="/targets#weight" className="pressable flex items-center gap-2 rounded-[18px] border border-dashed border-border px-4 py-3 text-[14px] text-fg-muted hover:bg-surface">
                  <Gauge className="size-4 text-accent" aria-hidden />{t("A weight goal? Set it here and your weigh-ins move it by themselves.")}
                </Link>
              ) : null}
            </section>
          );
        })
      )}

      <Link href={`/plan/recap?year=${thisYear}`} className="pressable flex items-center justify-between rounded-[20px] bg-surface px-4 py-3.5 text-[15px] shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
        <span>{t("Your {year} in review", { year: thisYear })}</span>
        <ChevronRight className="size-4 text-fg-muted" aria-hidden />
      </Link>

      {isSelf && ctx ? <AddGoalForm canShare={session.members.length > 1} measured={ctx} /> : null}
    </div>
  );
}
