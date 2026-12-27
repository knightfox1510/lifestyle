import { getSession } from "@/lib/session";
import { addDays, dayOfWeek, shortDate, shortDay, todayIn } from "@/lib/dates";
import { Badge, Card, EmptyState, cx } from "@/components/ui";
import { ColumnChart } from "@/components/charts";
import type { FitnessClass, WorkoutLog } from "@/lib/types";
import { KIND_META, classesOn } from "@/modules/fitness/meta";
import { ClassButtons, WorkoutForm } from "./client";
import { deleteWorkout, updateWorkout } from "./actions";
import { EditRecord } from "@/components/edit-record";
import { WORKOUT_KINDS } from "@/lib/types";
import { goalProgress, withLiftDays, type FitnessGoal } from "@/modules/fitness/goals";
import Link from "next/link";
import { GoalsCard } from "./goals-card";
import { getT } from "@/lib/i18n/server";
import { StatChips } from "@/components/blocks";
import { SessionGrid, TrainingWeek } from "@/components/fitness/training-week";
import { sessionGrid, weekSessions, weekTally, type PlanSession } from "@/modules/fitness/week";
import { loadPlan, planDayOn } from "@/lib/recomp";

import { loadMeetings } from "@/lib/calendar/feed";
import { busyBlocks } from "@/modules/calendar/day";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Workouts" };

/** The same workout logged again on a day (title, kind and minutes alike), kept together in the order logged. */
function groupRepeats(logs: WorkoutLog[]): WorkoutLog[][] {
  const groups = new Map<string, WorkoutLog[]>();
  for (const x of logs) {
    const k = `${x.kind}|${x.title}|${x.duration_minutes ?? ""}|${x.intensity ?? ""}|${x.status}`;
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  return [...groups.values()];
}

export default async function FitnessPage() {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  const today = todayIn(session.profile.timezone);
  const canWrite = session.accessTo("fitness", ownerId) === "write";
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [{ data: c }, { data: l }, { data: g }] = await Promise.all([
    session.supabase.from("fitness_classes").select("*").eq("owner_id", ownerId),
    // 12 weeks: the chart shows 8, goal streaks look further back.
    session.supabase.from("workout_logs").select("*").eq("owner_id", ownerId).gte("performed_on", addDays(monday, -84)).order("performed_on", { ascending: false }),
    session.supabase.from("fitness_goals").select("*").eq("owner_id", ownerId).eq("active", true).order("created_at"),
  ]);
  const classes = (c ?? []) as FitnessClass[];
  const logs = (l ?? []) as WorkoutLog[];
  const done = logs.filter((x) => x.status === "done");
  const thisWeek = done.filter((x) => x.performed_on >= monday);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(monday, -7 * (7 - i)));
  const t = await getT(session);
  const isSelf = ownerId === session.userId;

  // Lift days (Body → Strength) and, for you, meeting load from your Outlook calendar.
  const [{ data: liftRows }, firstCal] = await Promise.all([
    // 12 weeks, like the workouts: goal streaks look that far back.
    session.supabase.from("strength_sets").select("performed_on").eq("owner_id", ownerId).gte("performed_on", addDays(monday, -84)),
    isSelf ? loadMeetings(session.supabase, session.userId, session.profile.timezone, week[0]).catch(() => ({ connected: false as const })) : Promise.resolve({ connected: false as const }),
  ]);
  const liftDays = new Set(((liftRows ?? []) as { performed_on: string }[]).map((r) => r.performed_on));
  // Sets carry no duration: about 3 minutes a set (rest included), on days with no gym workout logged.
  const gymLogged = new Set(((l ?? []) as WorkoutLog[]).filter((x) => x.kind === "gym" && x.status === "done" && x.performed_on >= monday).map((x) => x.performed_on));
  const liftMinutes = 3 * ((liftRows ?? []) as { performed_on: string }[]).filter((r) => r.performed_on >= monday && !gymLogged.has(r.performed_on)).length;
  // Weekly goals count lifting days as gym sessions too.
  const goalLogs = withLiftDays((l ?? []) as WorkoutLog[], liftDays);
  const goals = ((g ?? []) as FitnessGoal[]).map((x) => ({ id: x.id, kind: x.kind, times_per_week: x.times_per_week, min_minutes: x.min_minutes, progress: goalProgress(x, goalLogs, today) }));
  const meetingMin = firstCal.connected
    ? await Promise.all(week.map(async (d, k) => {
        const r = k === 0 ? firstCal : await loadMeetings(session.supabase, session.userId, session.profile.timezone, d).catch(() => ({ connected: false as const }));
        return r.connected ? busyBlocks(r.meetings, d).reduce((a, b) => a + b.end - b.start, 0) : 0;
      }))
    : null;
  // The body plan's sessions this week (from the day it started), after any "today is different".
  const bodyPlan = await loadPlan(session, ownerId);
  const planSessions: PlanSession[] = bodyPlan
    ? week.flatMap((d) => {
        if (d < bodyPlan.started_on) return [];
        const w = planDayOn(bodyPlan, d).workout;
        if (w.kind !== "strength" && w.kind !== "activity") return [];
        const group = w.kind === "strength" ? "strength" : w.activity === "yoga" ? "mobility" : w.activity && ["walking", "running", "cycling", "swimming", "dance"].includes(w.activity) ? "cardio" : "sport";
        return [{ date: d, title: t(w.title), minutes: w.minutes, group }];
      })
    : [];
  const sessions = weekSessions({ week, today, classes, logs, liftDays, plan: planSessions });
  // Nothing left of this week in the plan (a Sunday, or a plan that starts later): show the plan's next 7 days.
  const comingUp = bodyPlan && !planSessions.some((p) => p.date > today)
    ? Array.from({ length: 7 }, (_, i) => addDays(addDays(today, 1) > bodyPlan.started_on ? addDays(today, 1) : bodyPlan.started_on, i)).map((d) => ({ date: d, w: planDayOn(bodyPlan, d).workout }))
    : [];
  // Training sessions (walks are the step target, not training), against the plan or your own goals.
  const tally = weekTally(sessions);
  const anyGoal = bodyPlan ? 0 : goals.find((x) => x.kind === "any")?.times_per_week ?? goals.filter((x) => x.kind !== "walk").reduce((a, x) => a + x.times_per_week, 0);
  const target = Math.max(tally.planned, anyGoal);
  const planCounts = bodyPlan ? { strength: bodyPlan.week.filter((d) => d.kind === "strength").length, activity: bodyPlan.week.filter((d) => d.kind === "activity").length } : null;
  const grid = sessionGrid({ weeks, logs, liftDays });
  const lang = `${session.profile.language ?? "en"}-IN`;
  const dayLetter = (d: string) => new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const weekLabel = (w: string) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${w}T12:00:00Z`));

  const renderLog = (x: WorkoutLog) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      {KIND_META[x.kind].icon} {x.title}
                      {x.external_id?.startsWith("hc:") ? <span className="text-xs text-fg-muted" title="From Health Connect"> · ⌚</span> : null}
                      <span className="text-xs text-fg-muted">{x.duration_minutes ? ` · ${x.duration_minutes} min` : ""}{x.intensity ? ` · effort ${x.intensity}/5` : ""}</span>
                    </span>
                    {canWrite ? (
                      <EditRecord
                        fields={[
                          { name: "performed_on", label: "Date", type: "date" },
                          { name: "kind", label: "Type", type: "select", options: WORKOUT_KINDS.map((k) => ({ value: k, label: `${KIND_META[k].icon} ${KIND_META[k].label}` })) },
                          { name: "title", label: "What", type: "text", maxLength: 100 },
                          { name: "duration_minutes", label: "Minutes", type: "number", min: 1, max: 600, step: 1 },
                          { name: "intensity", label: "Effort (1–5)", type: "number", min: 1, max: 5, step: 1 },
                          { name: "notes", label: "Notes", type: "textarea", maxLength: 500 },
                        ]}
                        values={{ performed_on: x.performed_on, kind: x.kind, title: x.title, duration_minutes: x.duration_minutes, intensity: x.intensity, notes: x.notes }}
                        onSave={updateWorkout.bind(null, x.id, ownerId)}
                      />
                    ) : null}
                    {ownerId === session.userId ? (
                      <ActionForm action={deleteWorkout.bind(null, x.id)}>
                        <button className="text-xs text-fg-muted hover:text-danger" aria-label="Delete workout">✕</button>
                      </ActionForm>
                    ) : null}
                  </li>);

  const dayCard = (d: string) => {
          const scheduled = classesOn(classes, d);
          const extra = logs.filter((x) => x.performed_on === d && !x.class_id);
          if (!scheduled.length && !extra.length) return null;
          return (
            <Card key={d} className={cx("!p-4", d === today && "ring-2 ring-accent/40")}>
              <p className="mb-2 text-sm font-semibold">{d === today ? "Today" : shortDay(d)} <span className="font-normal text-fg-muted">{shortDate(d)}</span></p>
              <ul className="space-y-2">
                {scheduled.map((cl) => {
                  const log = logs.find((x) => x.class_id === cl.id && x.performed_on === d);
                  return (
                    <li key={cl.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>
                        <span className="mr-2 font-mono text-fg-muted">{cl.start_time}</span>
                        {KIND_META[cl.kind].icon} {cl.name}
                        <span className="text-xs text-fg-muted"> · {cl.duration_minutes} min{cl.location ? ` · ${cl.location}` : ""}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {log ? <Badge tone={log.status === "done" ? "accent" : "warn"}>{log.status}</Badge> : null}
                        {canWrite && d <= today ? <ClassButtons classId={cl.id} ownerId={ownerId} date={d} status={log?.status ?? null} /> : null}
                      </span>
                    </li>
                  );
                })}
                {groupRepeats(extra).map((g) =>
                  g.length === 1 ? (
                    renderLog(g[0])
                  ) : (
                    <li key={g[0].id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm">
                          <span>
                            {KIND_META[g[0].kind].icon} {g[0].title}
                            <span className="text-xs text-fg-muted">{g[0].duration_minutes ? ` · ${g[0].duration_minutes} min` : ""}</span>
                            <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">× {g.length}</span>
                          </span>
                          <span className="text-xs text-fg-muted group-open:hidden">{t("Show each")}</span>
                        </summary>
                        <ul className="mt-2 space-y-2 border-l-2 border-border pl-3">{g.map((x) => renderLog(x))}</ul>
                      </details>
                    </li>
                  ),
                )}
              </ul>
            </Card>
          );
  };

  return (
    <div className="space-y-4">
      <StatChips
        items={[
          { tone: "orange", value: target ? `${tally.done}/${target}` : String(tally.done), label: t("training") },
          { tone: "green", value: String([...liftDays].filter((d) => d >= monday).length), label: t("lift days") },
          { tone: "blue", value: String(tally.walks), label: t("walks") },
          { tone: "lilac", value: `${liftMinutes ? "~" : ""}${thisWeek.filter((x) => x.kind !== "walk").reduce((a, x) => a + (x.duration_minutes ?? 0), 0) + liftMinutes}`, label: t("min trained") },
        ]}
      />

      <Card className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold">{t("Your training week")}</h2>
          <span className="text-[12px] text-fg-muted">{meetingMin ? t("blue bar: meetings from Outlook") : planSessions.length ? t("dashed: planned, ◆ body plan") : t("dashed: planned")}</span>
        </div>
        <TrainingWeek week={week} today={today} sessions={sessions} meetingMin={meetingMin} dayLabel={dayLetter} t={t} />
      </Card>

      {comingUp.length ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Coming up from your plan")}</h2>
            <Link href="/body/plan" className="text-[13px] font-medium text-accent">{t("Plan")} →</Link>
          </div>
          <ul className="divide-y divide-border">
            {comingUp.map(({ date, w }) => (
              <li key={date} className="flex items-center gap-3 py-2">
                <span className="w-12 shrink-0 text-[12px] text-fg-muted">{shortDay(date)} <b className="block text-[15px] font-semibold text-fg">{Number(date.slice(8))}</b></span>
                <span aria-hidden className={`h-8 w-1 shrink-0 rounded-full ${w.kind === "strength" ? "bg-accent" : w.kind === "activity" ? "bg-orange" : w.kind === "walk" ? "bg-blue" : "bg-border"}`} />
                <span className="min-w-0 flex-1 text-[13.5px]">
                  <span className={w.kind === "rest" ? "text-fg-muted" : "font-medium"}>{t(w.title)}</span>
                  {w.minutes ? <span className="text-fg-muted"> · {t("{n} min", { n: w.minutes })}</span> : null}
                  {w.exercises?.length ? <span className="block truncate text-[12px] text-fg-muted">{w.exercises.slice(0, 3).map((e) => e.name).join(", ")}{w.exercises.length > 3 ? ` +${w.exercises.length - 3}` : ""}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-2.5">
        <h2 className="text-[13px] font-semibold">{t("Sessions by type, last 8 weeks")}</h2>
        <SessionGrid grid={grid} weeks={weeks} weekLabel={weekLabel} t={t} />
      </Card>

      {planCounts ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Weekly goals")}</h2>
            <Link href="/body/plan" className="text-[13px] font-medium text-accent">{t("From your body plan")} →</Link>
          </div>
          <p className="text-[13px]">{planCounts.activity ? t("{s} strength sessions and {a} activities a week.", { s: planCounts.strength, a: planCounts.activity }) : t("{s} strength sessions a week.", { s: planCounts.strength })} {t("Walks are your step target, not a session. A class counts as that day's activity.")}</p>
          {goals.length || canWrite ? (
            <details className="group">
              <summary className="cursor-pointer list-none text-[13px] font-medium text-fg-muted [&::-webkit-details-marker]:hidden">{goals.length ? t("Your own goals ({n})", { n: goals.length }) : t("Add your own goals")} ›</summary>
              <div className="mt-2"><GoalsCard ownerId={ownerId} today={today} goals={goals} canWrite={canWrite} isSelf={ownerId === session.userId} /></div>
            </details>
          ) : null}
        </Card>
      ) : (
        <GoalsCard ownerId={ownerId} today={today} goals={goals} canWrite={canWrite} isSelf={ownerId === session.userId} />
      )}

      {canWrite ? <WorkoutForm ownerId={ownerId} today={today} /> : null}

      {classes.length === 0 && !bodyPlan ? (
        <EmptyState title="No classes scheduled">Add your gym or yoga timings under Schedule to get reminders and a weekly plan.</EmptyState>
      ) : null}

      <div className="space-y-2">
        {week.filter((d) => d === today || d === addDays(today, -1)).map((d) => dayCard(d))}
        {week.some((d) => d !== today && d !== addDays(today, -1) && (classesOn(classes, d).length || logs.some((x) => x.performed_on === d && !x.class_id))) ? (
          <details className="group space-y-2">
            <summary className="cursor-pointer list-none rounded-2xl bg-surface-2/60 px-4 py-2.5 text-[13px] font-medium [&::-webkit-details-marker]:hidden">{t("Other days this week")} ›</summary>
            <div className="mt-2 space-y-2">{week.filter((d) => d !== today && d !== addDays(today, -1)).map((d) => dayCard(d))}</div>
          </details>
        ) : null}
      </div>

      {done.length ? (
        <Card>
          <ColumnChart
            title="Workout minutes per week"
            data={weeks.map((w) => {
              const mins = done.filter((x) => x.performed_on >= w && x.performed_on <= addDays(w, 6)).reduce((a, x) => a + (x.duration_minutes ?? 0), 0);
              return { key: w, label: shortDate(w), value: mins, tooltip: `Week of ${shortDate(w)}: ${mins} min` };
            })}
            unit=" min"
            height={120}
          />
        </Card>
      ) : null}
    </div>
  );
}
