import Link from "next/link";
import { AREA_BY_KEY, GOAL_AREAS, goalProgress, roadmapBar, yearFraction } from "@/modules/goals/logic";
import type { Goal, GoalMilestone } from "@/lib/types";
import type { T } from "@/lib/i18n/core";
import { ScrollToNow } from "@/components/goals/scroll-to-now";
import { RoadmapView } from "@/components/goals/roadmap-view";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * The year as lanes: one lane per life area, one bar per goal from its start
 * to its finish line, a diamond for each dated step (filled when done) and a
 * line for today. Scrolls sideways on a phone.
 */
export function Roadmap({ rows, year, today, t }: { rows: { goal: Goal; milestones: GoalMilestone[] }[]; year: number; today: string; t: T }) {
  const lanes = GOAL_AREAS.map((a) => ({
    area: a,
    goals: rows.map((r) => ({ ...r, bar: roadmapBar(r.goal, year) })).filter((r) => r.goal.area === a.key && r.bar),
  })).filter((l) => l.goals.length);
  const nowAt = yearFraction(today, year);
  const pct = (f: number) => `${(f * 100).toFixed(2)}%`;

  if (!lanes.length) return <p className="text-sm text-fg-muted">{t("No goals run through {year} yet.", { year })}</p>;
  const list = (
    <div className="space-y-4">
      {lanes.map(({ area, goals }) => (
        <section key={area.key}>
          <p className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: area.color }}>
            <span aria-hidden className="size-2 rounded-full" style={{ background: area.color }} /> {t(area.label)}
          </p>
          <ul className="divide-y divide-border">
            {goals.map(({ goal, milestones }) => {
              const pr = goalProgress(goal, milestones);
              const next = milestones.filter((m) => !m.done_at && m.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0];
              return (
                <li key={goal.id}>
                  <Link href={`/plan/${goal.id}`} className="block py-2.5">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 text-[14px] font-medium">{goal.title}</span>
                      <span className="shrink-0 text-[12px] font-semibold tabular-nums" style={{ color: area.color }}>{pr.pct}%</span>
                    </span>
                    <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full" style={{ width: `${pr.pct}%`, background: area.color }} /></span>
                    {next || goal.due_date ? (
                      <span className="mt-1 block text-[12px] text-fg-muted">
                        {next ? t("Next: {step}", { step: next.title }) : null}
                        {next && goal.due_date ? " · " : null}
                        {goal.due_date ? t("by {date}", { date: new Date(`${goal.due_date}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) }) : null}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
  return <RoadmapView list={list} lanes={(
    <ScrollToNow at={nowAt} className="overflow-x-auto pb-1">
      <div className="relative min-w-[640px]">
        <div className="relative h-5 text-[12px] font-medium text-fg-muted" aria-hidden>
          {MONTHS.map((m, i) => (
            <span key={m} className="absolute" style={{ left: pct(yearFraction(`${year}-${String(i + 1).padStart(2, "0")}-01`, year) ?? 0) }}>{t(m)}</span>
          ))}
        </div>
        {nowAt !== null ? <div aria-hidden className="absolute bottom-0 top-5 z-10 w-0.5 bg-danger" style={{ left: pct(nowAt) }} /> : null}
        <div className="absolute inset-x-0 bottom-0 top-5" aria-hidden>
          {MONTHS.map((m, i) => (
            <span key={m} className="absolute inset-y-0 w-px bg-border/70" style={{ left: pct(yearFraction(`${year}-${String(i + 1).padStart(2, "0")}-01`, year) ?? 0) }} />
          ))}
        </div>
        {lanes.map(({ area, goals }) => (
          <div key={area.key} className="relative mt-2">
            <p className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: area.color }}>
              <span aria-hidden className="size-2 rounded-full" style={{ background: area.color }} /> {t(area.label)}
            </p>
            {goals.map(({ goal, milestones, bar }) => {
              const pr = goalProgress(goal, milestones);
              return (
                <div key={goal.id} className="relative h-11">
                  <Link
                    href={`/plan/${goal.id}`}
                    title={`${goal.title} · ${pr.pct}%`}
                    className="pressable absolute top-0.5 flex h-7 items-center overflow-hidden whitespace-nowrap rounded-full px-3 text-[12px] font-medium text-fg"
                    style={{ left: pct(bar!.left), width: pct(bar!.width), background: area.soft, boxShadow: `inset 0 0 0 1px ${area.color}` }}
                  >
                    <span className="truncate">{goal.title}{bar!.endsAfter || bar!.openEnd ? " →" : ""}</span>
                    <span aria-hidden className="absolute bottom-0 left-3 right-3 h-[3px] rounded-full bg-bg/60"><span className="block h-full rounded-full" style={{ width: `${pr.pct}%`, background: area.color }} /></span>
                  </Link>
                  {milestones.map((m) => {
                    const f = m.due_date ? yearFraction(m.due_date, year) : null;
                    return f === null ? null : (
                      <span
                        key={m.id}
                        aria-hidden
                        className="absolute top-[34px] size-2 rotate-45"
                        style={{ left: `calc(${pct(f)} - 4px)`, background: m.done_at ? AREA_BY_KEY[goal.area].color : "transparent", boxShadow: `inset 0 0 0 1.5px ${AREA_BY_KEY[goal.area].color}` }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </ScrollToNow>
  )} />;
}
