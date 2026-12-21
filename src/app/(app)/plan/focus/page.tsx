import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Card } from "@/components/ui";
import { FocusTimer, type FocusGoal, type FocusTask, type RunningFocus } from "@/components/goals/focus";
import { AREA_BY_KEY } from "@/modules/goals/logic";
import { climbFor, focusedMinutes, minutesOn, weekEmbers } from "@/modules/goals/plan";
import type { FocusSession, Task } from "@/lib/types";

export const metadata = { title: "Focus" };

export default async function FocusPage() {
  const session = await getSession();
  const t = await getT(session);
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const isSelf = session.subject.user_id === session.userId;
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 86400000).toISOString();

  const [{ data: rows }, { data: taskRows }, goals] = await Promise.all([
    session.supabase.from("focus_sessions").select("*").eq("owner_id", session.subject.user_id).gte("started_at", since).order("started_at", { ascending: false }),
    session.supabase.from("tasks").select("*").eq("owner_id", session.subject.user_id).is("done_at", null).is("parent_id", null).order("created_at"),
    loadGoals(session),
  ]);
  const sessions = (rows ?? []) as FocusSession[];
  const open = sessions.find((s) => !s.ended_at) ?? null;
  const finished = sessions.filter((s) => s.ended_at);

  const focusGoals: FocusGoal[] = goals
    .filter((g) => g.canWrite && g.goal.status === "active")
    .map((g) => ({ id: g.goal.id, title: g.goal.title, color: AREA_BY_KEY[g.goal.area].color, ...climbFor(finished, g.goal.id) }));
  const focusTasks: FocusTask[] = ((taskRows ?? []) as Task[]).map((x) => ({ id: x.id, title: x.title, est: x.est_minutes, goalId: x.goal_id }));
  const running: RunningFocus | null = open
    ? { id: open.id, started_at: open.started_at, planned_minutes: open.planned_minutes, theme: open.theme, goalId: open.goal_id, taskId: open.task_id }
    : null;

  const week = weekEmbers(finished, today, tz);
  const weekTotal = week.reduce((n, d) => n + d.minutes, 0);
  const warm = week.filter((d) => d.minutes > 0).length;
  const peak = Math.max(30, ...week.map((d) => d.minutes));
  const todayMin = minutesOn(finished, today, tz);
  const summits = focusGoals.reduce((n, g) => n + g.summits, 0);
  const dayName = (d: string) => new Intl.DateTimeFormat(`${session.profile.language ?? "en"}-IN`, { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const recent = finished.slice(0, 5);
  const goalName = new Map(goals.map((g) => [g.goal.id, g.goal.title]));

  return (
    <div className="space-y-5">
      {isSelf ? (
        <FocusTimer running={running} goals={focusGoals} tasks={focusTasks} defaultTheme={finished[0]?.theme ?? "climb"} todayMinutes={todayMin} />
      ) : null}

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("This week")}</h2>
          <p className="text-[13px] text-fg-muted tabular">{t("{n} min · {days} of 7 days", { n: weekTotal, days: warm })}</p>
        </div>
        <ol className="flex items-end justify-between gap-2" aria-label={t("Minutes focused each day this week")}>
          {week.map((d) => (
            <li key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span
                className="block w-full max-w-9 rounded-full"
                role="img"
                aria-label={t("{n} min", { n: d.minutes })}
                style={{ height: `${10 + (d.minutes / peak) * 38}px`, background: d.minutes ? "var(--sun)" : "var(--surface-2)", opacity: d.minutes ? 0.45 + 0.55 * (d.minutes / peak) : 1 }}
              />
              <span className={d.date === today ? "text-[12px] font-medium" : "text-[12px] text-fg-muted"}>{dayName(d.date)}</span>
            </li>
          ))}
        </ol>
        {summits ? <p className="text-[13px] text-fg-muted">{t("{n} summits reached so far", { n: summits })}</p> : null}
      </Card>

      {recent.length ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Recent sessions")}</h2>
          <ul className="divide-y divide-border">
            {recent.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                <span className="min-w-0 truncate">{s.goal_id ? (goalName.get(s.goal_id) ?? t("A goal")) : t("Open focus")}</span>
                <span className="shrink-0 text-fg-muted tabular">{focusedMinutes(s)} {t("min")}{s.completed ? "" : ` · ${t("stopped early")}`}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
