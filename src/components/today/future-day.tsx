import Link from "next/link";
import { CalendarClock, Dumbbell, ListTodo, Pill, Sparkles, Brush, Gift, Stethoscope } from "lucide-react";
import type { AppSession } from "@/lib/session";
import { addDays, dayOfWeek } from "@/lib/dates";
import type { FitnessClass, Medicine, Occasion, Supplement } from "@/lib/types";
import { doseLabel, slotsForDay } from "@/modules/medicines/logic";
import { stepOn } from "@/modules/medicines/cycle";
import { isDueOn } from "@/modules/schedule";
import { supplementRepeat, TIMING_LABEL } from "@/modules/supplements/meta";
import { nextOccurrence } from "@/modules/occasions/logic";
import { TEST_KIND_META, type PlannedTest } from "@/modules/medical/planned";
import { loadMeetings, type MeetingsResult } from "@/lib/calendar/feed";
import { PlanForDay } from "@/components/today/plan-for-day";

type T = (k: string, v?: Record<string, string | number>) => string;
type Row = { time: string | null; title: string; detail?: string | null; href: string; note?: string | null };

/**
 * A day ahead (tomorrow, next week): what's planned, read-only, from what the person and their household have
 * scheduled. Nothing here can be logged yet; tasks can be planned for the day.
 */
export async function FutureDay({ session, ownerId, date, t }: { session: AppSession; ownerId: string; date: string; t: T }) {
  const isSelf = ownerId === session.userId;
  const tz = session.profile.timezone;
  const can = (m: string) => session.isShown(m) && session.accessTo(m, ownerId) !== "none";
  const none = Promise.resolve({ data: null });
  const [meds, sups, tasks, tests, classes, occasions, chores, cal] = await Promise.all([
    can("medicines") ? session.supabase.from("medicines").select("*").eq("owner_id", ownerId).eq("active", true) : none,
    can("supplements") ? session.supabase.from("supplements").select("*").eq("owner_id", ownerId).eq("active", true).order("sort") : none,
    isSelf && can("goals") ? session.supabase.from("tasks").select("id, title, planned_start, est_minutes, planned_date, due_date").eq("owner_id", ownerId).is("done_at", null).or(`planned_date.eq.${date},due_date.eq.${date}`).limit(30) : none,
    can("medical_records") ? session.supabase.from("planned_tests").select("*").eq("owner_id", ownerId).eq("due_on", date) : none,
    can("fitness") ? session.supabase.from("fitness_classes").select("*").eq("owner_id", ownerId).eq("active", true) : none,
    session.isModuleEnabled("occasions") ? session.supabase.from("occasions").select("*").eq("household_id", session.household.id) : none,
    session.isModuleEnabled("chores") ? session.supabase.from("chores").select("id, name, emoji, next_due_on").eq("household_id", session.household.id).is("archived_at", null).eq("next_due_on", date) : none,
    isSelf
      ? Promise.race([loadMeetings(session.supabase, session.userId, tz, date), new Promise<MeetingsResult>((r) => setTimeout(() => r({ connected: false }), 2500))])
      : Promise.resolve({ connected: false } as MeetingsResult),
  ]);

  const sections: { key: string; title: string; Icon: typeof Pill; rows: Row[] }[] = [];

  // Medicines: that day's doses and amounts; a dose cycle's step change is called out.
  const medRows: Row[] = slotsForDay((meds.data ?? []) as Medicine[], [], date).map((s) => {
    const st = stepOn(s.medicine, date);
    const prev = stepOn(s.medicine, addDays(date, -1));
    const changed = st && prev && st.index !== prev.index && st.amount !== prev.amount;
    return { time: s.time, title: s.medicine.name, detail: doseLabel(s.medicine, date), href: "/medicines", note: changed ? t("dose changes today") : null };
  });
  if (medRows.length) sections.push({ key: "meds", title: t("Medicines"), Icon: Pill, rows: medRows });

  const supRows: Row[] = ((sups.data ?? []) as (Supplement & { created_at: string })[])
    .filter((x) => isDueOn(supplementRepeat(x), date))
    .map((x) => ({ time: null, title: x.name, detail: [x.dose, t(TIMING_LABEL[x.timing])].filter(Boolean).join(" · "), href: "/supplements" }));
  if (supRows.length) sections.push({ key: "sups", title: t("Supplements"), Icon: Sparkles, rows: supRows });

  const testRows: Row[] = ((tests.data ?? []) as PlannedTest[]).map((x) => ({ time: x.due_time, title: `${TEST_KIND_META[x.kind].icon} ${x.title}`, detail: [x.place, x.fasting ? t("fasting") : null].filter(Boolean).join(" · "), href: "/medical/labs", note: x.fasting ? t("Fast after dinner the night before") : null }));
  if (testRows.length) sections.push({ key: "tests", title: t("Planned tests"), Icon: Stethoscope, rows: testRows });

  const dow = dayOfWeek(date);
  const classRows: Row[] = ((classes.data ?? []) as FitnessClass[]).filter((c) => c.days_of_week.includes(dow)).sort((a, b) => a.start_time.localeCompare(b.start_time)).map((c) => ({ time: c.start_time.slice(0, 5), title: c.name, detail: [`${c.duration_minutes} min`, c.location].filter(Boolean).join(" · "), href: "/fitness/classes" }));
  if (classRows.length) sections.push({ key: "classes", title: t("Classes"), Icon: Dumbbell, rows: classRows });

  const meetingRows: Row[] = cal.connected ? cal.meetings.map((m) => ({ time: m.startDate < date ? null : m.start, title: m.title, detail: m.startDate < date || m.endDate > date ? t("All day") : `${m.start}–${m.end}`, href: "/" })) : [];
  if (meetingRows.length) sections.push({ key: "meetings", title: t("Calendar"), Icon: CalendarClock, rows: meetingRows });

  const taskRows: Row[] = ((tasks.data ?? []) as { id: string; title: string; planned_start: string | null; est_minutes: number; planned_date: string | null; due_date: string | null }[])
    .sort((a, b) => (a.planned_start ?? "99").localeCompare(b.planned_start ?? "99"))
    .map((x) => ({ time: x.planned_start?.slice(0, 5) ?? null, title: x.title, detail: [`${x.est_minutes} min`, x.due_date === date && x.planned_date !== date ? t("due") : null].filter(Boolean).join(" · "), href: "/plan" }));
  if (taskRows.length || (isSelf && can("goals"))) sections.push({ key: "tasks", title: t("Plan"), Icon: ListTodo, rows: taskRows });

  const occRows: Row[] = ((occasions.data ?? []) as Occasion[]).filter((o) => nextOccurrence(o, date) === date).map((o) => ({ time: null, title: o.title, detail: o.person, href: "/occasions" }));
  if (occRows.length) sections.push({ key: "occasions", title: t("Occasions"), Icon: Gift, rows: occRows });

  const choreRows: Row[] = ((chores.data ?? []) as { id: string; name: string; emoji: string | null }[]).map((c) => ({ time: null, title: `${c.emoji ?? ""} ${c.name}`.trim(), href: "/chores" }));
  if (choreRows.length) sections.push({ key: "chores", title: t("Chores due"), Icon: Brush, rows: choreRows });

  const empty = !sections.some((s) => s.rows.length);
  return (
    <div className="space-y-4" aria-label={t("Plans for the day")}>
      {empty ? <p className="rounded-[20px] bg-surface p-4 text-sm text-fg-muted shadow-[0_0_0_1px_var(--border)]">{t("Nothing scheduled yet. Plan something below.")}</p> : null}
      {sections.map((s) => (
        <section key={s.key} className="space-y-1 rounded-[20px] bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--border)]" aria-label={s.title}>
          <h2 className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-fg-muted"><s.Icon className="size-4" aria-hidden /> {s.title}</h2>
          {s.rows.length ? (
            <ul className="divide-y divide-border">
              {s.rows.map((r, i) => (
                <li key={i}>
                  <Link href={r.href} className="flex items-center gap-3 py-2">
                    <span className="w-12 shrink-0 font-mono text-[13px] text-fg-muted">{r.time ?? "·"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{r.title}</span>
                      {r.detail || r.note ? <span className="block truncate text-[13px] text-fg-muted">{r.note ? <span className="font-semibold text-fg">{r.note}</span> : null}{r.note && r.detail ? " · " : ""}{r.detail}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {s.key === "tasks" && isSelf && can("goals") ? <PlanForDay date={date} /> : null}
        </section>
      ))}
      <p className="text-center text-xs text-fg-muted">{t("Doses and check-ins can be logged on the day.")}</p>
    </div>
  );
}
