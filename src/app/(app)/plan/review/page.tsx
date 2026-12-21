import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Card } from "@/components/ui";
import { ReflectionForm } from "@/components/goals/review";
import { AREA_BY_KEY } from "@/modules/goals/logic";
import { MOODS, addDays, journalDays, reviewWeek, weekDays, weekStart } from "@/modules/goals/review";
import type { FocusSession, JournalEntry, Task, WeeklyReflection } from "@/lib/types";

export const metadata = { title: "Weekly review" };

const rise = (i: number) => ({ animation: `fx-rise .5s ${0.12 * i}s cubic-bezier(.2,.9,.3,1) both` });

export default async function ReviewPage({ searchParams }: PageProps<"/plan/review">) {
  const session = await getSession();
  const t = await getT(session);
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const ownerId = session.subject.user_id;
  const isSelf = ownerId === session.userId;
  const thisWeek = weekStart(today);
  const { week: wParam } = await searchParams;
  const asked = typeof wParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(wParam) ? weekStart(wParam) : thisWeek;
  const start = asked > thisWeek ? thisWeek : asked;
  const end = addDays(start, 6);
  // Fetch a day either side so the person's own time zone can't push something out of range.
  const from = `${addDays(start, -1)}T00:00:00Z`;
  const to = `${addDays(end, 2)}T00:00:00Z`;

  const [goals, { data: taskRows }, { data: sessRows }, { data: entryRows }, { data: moodRows }, { data: refl }] = await Promise.all([
    loadGoals(session),
    session.supabase.from("tasks").select("*").eq("owner_id", ownerId).is("parent_id", null).gte("done_at", from).lt("done_at", to),
    session.supabase.from("focus_sessions").select("*").eq("owner_id", ownerId).gte("started_at", from).lt("started_at", to),
    session.supabase.from("journal_entries").select("entry_date, body, mood").eq("owner_id", ownerId).gte("entry_date", start).lte("entry_date", end),
    session.supabase.from("daily_checkins").select("checkin_date, mood").eq("owner_id", ownerId).gte("checkin_date", start).lte("checkin_date", end),
    session.supabase.from("weekly_reflections").select("*").eq("owner_id", ownerId).eq("week_start", start).maybeSingle(),
  ]);
  const r = reviewWeek({
    start,
    tz,
    goals,
    tasks: (taskRows ?? []) as Task[],
    sessions: (sessRows ?? []) as FocusSession[],
    days: journalDays((entryRows ?? []) as Pick<JournalEntry, "entry_date" | "body" | "mood">[], (moodRows ?? []) as { checkin_date: string; mood: number | null }[]),
  });
  const reflection = (refl ?? null) as WeeklyReflection | null;
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  const range = `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(end, { day: "numeric", month: "short" })}`;
  const headline = r.tone === "strong" ? t("A big week") : r.tone === "steady" ? t("A steady week") : t("A quiet week");
  const lede =
    r.tone === "quiet"
      ? t("Nothing ticked off this week. That's allowed. Pick one small step for the week ahead.")
      : t("{steps} steps, {tasks} tasks and {min} minutes of focus.", { steps: r.stepsDone, tasks: r.tasksDone, min: r.focus.minutes });
  const peak = Math.max(30, ...r.focus.perDay.map((d) => d.minutes));
  const isCurrent = start === thisWeek;
  let i = 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/plan/review?week=${addDays(start, -7)}`} scroll={false} aria-label={t("Previous week")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden /></Link>
        <p className="text-[14px] font-medium tabular">{isCurrent ? `${t("This week")} · ${range}` : range}</p>
        {!isCurrent ? <Link href={`/plan/review?week=${addDays(start, 7)}`} scroll={false} aria-label={t("Next week")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-9" aria-hidden />}
      </div>

      <Card className="text-center" style={{ ...rise(i++), background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Weekly review")}</p>
        <h2 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em]">{headline}</h2>
        <p className="mx-auto mt-2 max-w-sm text-[14px] text-fg-muted">{lede}</p>
      </Card>

      <div className="grid grid-cols-3 gap-3">
        {[
          { n: r.stepsDone, label: t("Steps ticked") },
          { n: r.tasksDone, label: t("Tasks done") },
          { n: r.focus.minutes, label: t("Focus minutes") },
        ].map((x) => (
          <Card key={x.label} className="text-center !p-3" style={rise(i++)}>
            <p className="text-[30px] font-semibold leading-none tracking-[-0.04em] tabular">{x.n}</p>
            <p className="mt-1.5 text-[12px] text-fg-muted">{x.label}</p>
          </Card>
        ))}
      </div>

      {r.goalsFinished.length ? (
        <Card style={{ ...rise(i++), background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
          <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Goals finished")}</p>
          <ul className="mt-2 space-y-1">
            {r.goalsFinished.map((g) => <li key={g.id} className="text-[17px] font-semibold">🏔️ {g.title}</li>)}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-3" style={rise(i++)}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Focus")}</h2>
          <p className="text-[13px] text-fg-muted tabular">{t("{days} of 7 days", { days: r.focus.emberDays })}</p>
        </div>
        <ol className="flex items-end justify-between gap-2" aria-label={t("Minutes focused each day this week")}>
          {r.focus.perDay.map((d) => (
            <li key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="block w-full max-w-9 rounded-full" role="img" aria-label={t("{n} min", { n: d.minutes })} style={{ height: `${10 + (d.minutes / peak) * 38}px`, background: d.minutes ? "var(--sun)" : "var(--surface-2)", opacity: d.minutes ? 0.45 + 0.55 * (d.minutes / peak) : 1 }} />
              <span className={d.date === r.focus.bestDay ? "text-[12px] font-medium" : "text-[12px] text-fg-muted"}>{fmt(d.date, { weekday: "narrow" })}</span>
            </li>
          ))}
        </ol>
        {r.focus.bestDay ? <p className="text-[13px] text-fg-muted">{t("Best day: {day}", { day: fmt(r.focus.bestDay, { weekday: "long" }) })}</p> : null}
      </Card>

      {r.moved.length ? (
        <Card className="space-y-3" style={rise(i++)}>
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Goals that moved")}</h2>
          <ul className="space-y-2">
            {r.moved.map((g) => (
              <li key={g.id}>
                <Link href={`/plan/${g.id}`} className="flex items-center justify-between gap-3 text-[15px]">
                  <span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: AREA_BY_KEY[g.area].color }} aria-hidden /><span className="truncate">{g.title}</span></span>
                  <span className="shrink-0 text-[13px] text-fg-muted tabular">{g.steps === 1 ? t("1 step") : t("{n} steps", { n: g.steps })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {session.isModuleEnabled("journal") || r.moods.logged ? (
        <Card style={rise(i++)}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("How it felt")}</h2>
              <p className="mt-1.5 text-[15px]">
                {r.moods.average !== null ? <>{MOODS[Math.round(r.moods.average) - 1].emoji} {t("average mood {n} of 5", { n: r.moods.average })}</> : t("No moods logged this week")}
                {r.moods.wrote ? <span className="text-fg-muted"> · {t("wrote on {n} days", { n: r.moods.wrote })}</span> : null}
              </p>
            </div>
            {session.isModuleEnabled("journal") ? <Link href="/journal" className="text-[14px] font-medium text-accent hover:underline">{t("Journal")}</Link> : null}
          </div>
        </Card>
      ) : null}

      {r.nextWeek.length ? (
        <Card className="space-y-3" style={rise(i++)}>
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Coming up next week")}</h2>
          <ul className="space-y-2">
            {r.nextWeek.slice(0, 5).map((n) => (
              <li key={n.id} className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0"><span className="block truncate">{n.title}</span><span className="block truncate text-[12px] text-fg-muted">{n.goalTitle}</span></span>
                <span className="shrink-0 text-[13px] text-fg-muted">{fmt(n.due, { weekday: "short", day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Link href={`/plan/recap?year=${today.slice(0, 4)}`} className="pressable flex items-center justify-between rounded-[20px] bg-surface px-4 py-3.5 text-[15px] shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
        <span>{t("Your {year} in review", { year: today.slice(0, 4) })}</span>
        <ChevronRight className="size-4 text-fg-muted" aria-hidden />
      </Link>

      <ReflectionForm key={start} week={start} win={reflection?.win ?? ""} nextFocus={reflection?.next_focus ?? ""} canWrite={isSelf} />
      <p className="sr-only">{weekDays(start).join(", ")}</p>
    </div>
  );
}
