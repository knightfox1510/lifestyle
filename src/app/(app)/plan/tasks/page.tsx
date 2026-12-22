import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { localDate, todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { loadMeetings } from "@/lib/calendar/feed";
import { busyBlocks, freeBlocks } from "@/modules/calendar/day";
import { AREA_BY_KEY, dayNum, dueLabel } from "@/modules/goals/logic";
import { hhmm, taskBlocks } from "@/modules/goals/plan";
import { repeatLabel } from "@/modules/goals/repeat";
import { Card, EmptyState } from "@/components/ui";
import { AddTaskForm, DayTimeline, PlanMyDay, TaskItem, type DayItem, type TaskRow } from "@/components/goals/tasks";
import type { Task } from "@/lib/types";

export const metadata = { title: "Tasks" };

const t5 = (s: string | null) => (s ? s.slice(0, 5) : null);
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

export default async function TasksPage() {
  const session = await getSession();
  const t = await getT(session);
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const isSelf = session.subject.user_id === session.userId;

  const [{ data }, goals] = await Promise.all([
    session.supabase.from("tasks").select("*").order("created_at"),
    loadGoals(session),
  ]);
  const goalOf = new Map(goals.map((g) => [g.goal.id, g.goal]));
  const mine = ((data ?? []) as Task[]).filter((x) => x.owner_id === session.subject.user_id);
  const tasks = mine.filter((x) => !x.parent_id);
  const subsOf = new Map<string, Task[]>();
  for (const x of mine.filter((m) => m.parent_id)) subsOf.set(x.parent_id!, [...(subsOf.get(x.parent_id!) ?? []), x]);
  const canWrite = isSelf || session.accessTo("goals", session.subject.user_id) === "write";

  const row = (x: Task): TaskRow => {
    const g = x.goal_id ? goalOf.get(x.goal_id) : null;
    const inDays = x.due_date ? dayNum(x.due_date) - dayNum(today) : null;
    return {
      id: x.id,
      title: x.title,
      est: x.est_minutes,
      due: x.due_date ? dueLabel(inDays, x.due_date, locale) : null,
      overdue: inDays !== null && inDays < 0 && !x.done_at,
      start: t5(x.planned_start),
      plannedToday: x.planned_date === today,
      done: Boolean(x.done_at),
      goalTitle: g?.title ?? null,
      color: g ? AREA_BY_KEY[g.area].color : "var(--accent)",
      repeat: repeatLabel(x.repeat),
      subs: (subsOf.get(x.id) ?? []).map((c) => ({ id: c.id, title: c.title, done: Boolean(c.done_at) })),
    };
  };

  // Meetings only for the signed-in person's own day.
  const cal = isSelf ? await loadMeetings(session.supabase, session.userId, tz, today) : ({ connected: false } as const);
  const meetings = cal.connected ? cal.meetings.filter((m) => !m.allDay && m.startDate <= today && m.endDate >= today) : [];
  const busy = busyBlocks(meetings, today);

  const todays = tasks.filter((x) => x.planned_date === today);
  const timed = todays.filter((x) => x.planned_start && !x.done_at).map((x) => ({ x, s: mins(x.planned_start!) }));
  const items: DayItem[] = [
    ...meetings.map((m) => ({ s: mins(m.start), it: { kind: "meeting", start: m.start, end: m.end, title: m.title, online: m.online, tentative: m.tentative } as DayItem })),
    ...timed.map(({ x, s }) => ({ s, it: { kind: "task", start: hhmm(s), end: hhmm(s + x.est_minutes), row: row(x) } as DayItem })),
  ]
    .sort((a, b) => a.s - b.s)
    .map((e) => e.it);
  // Free gaps of 30+ minutes, shown between entries.
  const gaps = freeBlocks([...busy, ...taskBlocks(tasks.filter((x) => x.owner_id === session.userId), today)].sort((a, b) => a.start - b.start), 8 * 60, 20 * 60, 30);
  const withGaps: DayItem[] = [
    ...items,
    ...gaps.map((g) => ({ kind: "gap", start: hhmm(g.start), end: hhmm(g.end), minutes: g.end - g.start }) as DayItem),
  ].sort((a, b) => a.start.localeCompare(b.start) || (a.kind === "gap" ? 1 : -1));

  const untimedToday = todays.filter((x) => !x.planned_start && !x.done_at);
  const later = tasks.filter((x) => x.planned_date !== today && !x.done_at);
  const doneToday = tasks.filter((x) => x.done_at && (x.planned_date === today || localDate(x.done_at, tz) === today));
  const openCount = untimedToday.length + later.length + timed.length;

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Today")}</h2>
          {isSelf && canWrite && openCount > 0 ? <PlanMyDay connected={cal.connected} /> : null}
        </div>
        <DayTimeline items={withGaps} canWrite={canWrite} />
        {!cal.connected && isSelf ? <p className="text-[12px] text-fg-muted">{t("Connect your work calendar in Settings and tasks are planned around your meetings.")}</p> : null}
      </Card>

      {untimedToday.length ? (
        <div className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("For today, no time yet")}</h2>
          {untimedToday.map((x) => <TaskItem key={x.id} row={row(x)} canWrite={canWrite} />)}
        </div>
      ) : null}

      {canWrite ? <AddTaskForm goals={goals.filter((g) => g.canWrite && g.goal.status !== "done").map((g) => ({ id: g.goal.id, title: g.goal.title }))} /> : null}

      {later.length ? (
        <div className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Up next")}</h2>
          {later.map((x) => <TaskItem key={x.id} row={row(x)} canWrite={canWrite} />)}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState title={t("No tasks yet")}>{t("Add what needs doing, say how long it takes, and Daybeat fits it into the gaps between your meetings.")}</EmptyState>
      ) : null}

      {doneToday.length ? (
        <div className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Done today")}</h2>
          {doneToday.map((x) => <TaskItem key={x.id} row={row(x)} canWrite={canWrite} />)}
        </div>
      ) : null}
    </div>
  );
}
