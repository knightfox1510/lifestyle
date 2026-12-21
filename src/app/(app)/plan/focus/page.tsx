import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Card } from "@/components/ui";
import { FocusTimer, type FocusGoal, type FocusTask, type RunningFocus } from "@/components/goals/focus";
import { AREA_BY_KEY, goalProgress } from "@/modules/goals/logic";
import { loadMeetings } from "@/lib/calendar/feed";
import { busyBlocks } from "@/modules/calendar/day";
import { Block } from "@/components/blocks";
import type { Tone } from "@/components/ui";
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
  // Meetings per day from your Outlook calendar (one fetch, cached), to stack under focus time.
  const first = isSelf ? await loadMeetings(session.supabase, session.userId, tz, week[0].date).catch(() => ({ connected: false as const })) : { connected: false as const };
  const meetingMin = first.connected
    ? await Promise.all(week.map(async (d, k) => {
        const r = k === 0 ? first : await loadMeetings(session.supabase, session.userId, tz, d.date).catch(() => ({ connected: false as const }));
        return r.connected ? busyBlocks(r.meetings, d.date).reduce((a, b) => a + b.end - b.start, 0) : 0;
      }))
    : week.map(() => 0);
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
  const packedK = meetingMin.reduce((best, m, k) => (m > (meetingMin[best] ?? 0) ? k : best), 0);
  const packed = first.connected && meetingMin[packedK] >= 300 && week[packedK].date >= today ? { day: new Intl.DateTimeFormat(`${session.profile.language ?? "en"}-IN`, { weekday: "long", timeZone: "UTC" }).format(new Date(`${week[packedK].date}T12:00:00Z`)), min: meetingMin[packedK] } : null;
  const stackPeak = Math.max(60, ...week.map((d, k) => d.minutes + meetingMin[k]));
  const TONES: Tone[] = ["blue", "yellow", "orange", "green"];
  const goalBlocks = goals.filter((g) => g.goal.status === "active").slice(0, 4).map((g, k) => ({ id: g.goal.id, title: g.goal.title, pr: goalProgress(g.goal, g.milestones), tone: TONES[k % TONES.length] }));
  const weekTotal = week.reduce((n, d) => n + d.minutes, 0);
  const warm = week.filter((d) => d.minutes > 0).length;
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
          <h2 className="text-[13px] font-semibold">{t("This week")}</h2>
          <p className="text-[12px] text-fg-muted tabular">{first.connected ? t("focus on meetings, from Outlook") : t("{n} min · {days} of 7 days", { n: weekTotal, days: warm })}</p>
        </div>
        <ol className="flex h-[96px] items-end justify-between gap-2" aria-label={t("Minutes focused each day this week")}>
          {week.map((d, k) => (
            <li key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <span className="flex w-full max-w-[30px] flex-col justify-end" role="img" aria-label={first.connected ? t("{n} min focus, {m} in meetings", { n: d.minutes, m: hm(meetingMin[k]) }) : t("{n} min", { n: d.minutes })}>
                {d.minutes ? <span className="block origin-bottom rounded-t-[10px] bg-lilac [animation:bar-grow_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ height: `${Math.max(5, (d.minutes / stackPeak) * 72)}px`, animationDelay: `${k * 50}ms`, borderRadius: meetingMin[k] ? "10px 10px 0 0" : "10px" }} /> : null}
                {meetingMin[k] ? <span className="block origin-bottom rounded-b-[6px] [animation:bar-grow_.7s_cubic-bezier(.3,.8,.3,1)_both]" style={{ height: `${Math.max(5, (meetingMin[k] / stackPeak) * 72)}px`, background: meetingMin[k] >= 300 ? "var(--orange)" : "var(--blue)", animationDelay: `${k * 50}ms`, borderRadius: d.minutes ? "0 0 6px 6px" : "6px" }} /> : null}
                {!d.minutes && !meetingMin[k] ? <span className="block h-2 rounded-full bg-surface-2" /> : null}
              </span>
              <span className={d.date === today ? "text-[11px] font-semibold" : "text-[11px] text-fg-muted"}>{dayName(d.date)}</span>
            </li>
          ))}
        </ol>
        {packed ? <p className="rounded-xl px-3 py-2 text-[13px]" style={{ background: "color-mix(in oklab, var(--orange) 22%, var(--surface))" }}><b>{t("{day} is packed ({time}).", { day: packed.day, time: hm(packed.min) })}</b> {t("Put focus time on a lighter day.")}</p> : null}
        {summits ? <p className="text-[13px] text-fg-muted">{t("{n} summits reached so far", { n: summits })}</p> : null}
      </Card>

      {goalBlocks.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {goalBlocks.map((g) => (
            <Link key={g.id} href={`/plan/${g.id}`} className="pressable card-lift block">
              <Block tone={g.tone} className="min-h-[112px]">
                <p className="truncate text-[12px] font-semibold opacity-85">{g.title}</p>
                <p className="font-display mt-1.5 text-[34px] leading-none tabular-nums">{g.pr.done}/{g.pr.total}</p>
                <p className="mt-1 text-[12px] opacity-90">{t("steps done")}</p>
              </Block>
            </Link>
          ))}
        </div>
      ) : null}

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
