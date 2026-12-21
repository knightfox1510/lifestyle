import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Card, EmptyState } from "@/components/ui";
import { GoalMountain } from "@/components/goals/mountain";
import { overallProgress } from "@/modules/goals/logic";
import { recapYear } from "@/modules/goals/recap";
import type { FocusSession, JournalEntry, LibraryItem, Task } from "@/lib/types";

export const metadata = { title: "Year in review" };

const rise = (i: number) => ({ animation: `fx-rise .5s ${0.1 * i}s cubic-bezier(.2,.9,.3,1) both` });

export default async function RecapPage({ searchParams }: PageProps<"/plan/recap">) {
  const session = await getSession();
  const t = await getT(session);
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const thisYear = Number(today.slice(0, 4));
  const { year: yParam } = await searchParams;
  const year = typeof yParam === "string" && /^\d{4}$/.test(yParam) ? Math.min(Math.max(Number(yParam), thisYear - 5), thisYear) : thisYear;
  const ownerId = session.subject.user_id;
  const from = `${year - 1}-12-31T00:00:00Z`;
  const to = `${year + 1}-01-02T00:00:00Z`;
  const hid = session.household.id;
  const on = (m: string) => session.isShown(m);

  const [goals, tasks, sessions, journal, books, jars, chores] = await Promise.all([
    loadGoals(session),
    session.supabase.from("tasks").select("done_at").eq("owner_id", ownerId).is("parent_id", null).gte("done_at", from).lt("done_at", to),
    session.supabase.from("focus_sessions").select("*").eq("owner_id", ownerId).gte("started_at", from).lt("started_at", to),
    on("journal") ? session.supabase.from("journal_entries").select("entry_date, body, mood").eq("owner_id", ownerId).gte("entry_date", `${year}-01-01`).lte("entry_date", `${year}-12-31`) : { data: [] },
    on("library") ? session.supabase.from("library_items").select("title, kind, finished_on, rating").eq("owner_id", ownerId).eq("status", "done").gte("finished_on", `${year}-01-01`).lte("finished_on", `${year}-12-31`) : { data: [] },
    on("jars") ? session.supabase.from("jars").select("id").is("archived_at", null) : { data: [] },
    on("chores") ? session.supabase.from("chore_log").select("done_by, points").eq("household_id", hid).gte("done_on", `${year}-01-01`).lte("done_on", `${year}-12-31`) : { data: [] },
  ]);
  const jarIds = ((jars.data ?? []) as { id: string }[]).map((j) => j.id);
  const { data: entries } = jarIds.length ? await session.supabase.from("jar_entries").select("amount, entry_date").in("jar_id", jarIds).gt("amount", 0).gte("entry_date", `${year}-01-01`).lte("entry_date", `${year}-12-31`) : { data: [] };
  const log = (chores.data ?? []) as { done_by: string; points: number }[];

  const r = recapYear({
    year,
    tz,
    goals,
    tasks: (tasks.data ?? []) as Pick<Task, "done_at">[],
    sessions: (sessions.data ?? []) as FocusSession[],
    journal: ((journal.data ?? []) as Pick<JournalEntry, "entry_date" | "body" | "mood">[]).map((j) => ({ entry_date: j.entry_date, mood: j.mood, hasText: Boolean(j.body?.trim()) })),
    books: (books.data ?? []) as Pick<LibraryItem, "title" | "kind" | "finished_on" | "rating">[],
    deposits: ((entries ?? []) as { amount: number; entry_date: string }[]).map((e) => ({ amount: Number(e.amount), entry_date: e.entry_date })),
    chores: { you: log.filter((l) => l.done_by === ownerId).reduce((n, l) => n + l.points, 0), them: log.filter((l) => l.done_by !== ownerId).reduce((n, l) => n + l.points, 0) },
  });
  const pct = overallProgress(goals).pct;
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  const hours = Math.floor(r.focus.minutes / 60);
  const tiles = [
    { n: r.stepsDone, label: t("Steps ticked") },
    { n: r.tasksDone, label: t("Tasks done") },
    { n: hours >= 1 ? `${hours}h` : `${r.focus.minutes}m`, label: t("Focused") },
    { n: r.goals.finished.length, label: t("Goals finished") },
  ];
  let i = 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/plan/recap?year=${year - 1}`} scroll={false} aria-label={t("Previous year")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden /></Link>
        <p className="text-[14px] font-medium tabular">{year}</p>
        {year < thisYear ? <Link href={`/plan/recap?year=${year + 1}`} scroll={false} aria-label={t("Next year")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-9" aria-hidden />}
      </div>

      {r.empty ? (
        <EmptyState title={t("Nothing to look back on yet")}>{t("Tick steps, finish tasks and focus, and your year builds up here.")}</EmptyState>
      ) : (
        <>
          <Card className="overflow-hidden !p-0" style={{ ...rise(i++), background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
            <div className="px-4 pt-4 text-center sm:px-5">
              <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Your {year} in review", { year })}</p>
              <h2 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em]">{t("{n}% of the way up", { n: pct })}</h2>
            </div>
            <GoalMountain pct={pct} label={t("{n}% of the way up across your goals", { n: pct })} />
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tiles.map((x) => (
              <Card key={x.label} className="text-center" style={rise(i++)}>
                <p className="text-[28px] font-semibold leading-none tracking-[-0.03em] tabular">{x.n}</p>
                <p className="mt-1.5 text-[12px] text-fg-muted">{x.label}</p>
              </Card>
            ))}
          </div>

          {r.goals.finished.length || r.goals.furthest ? (
            <Card className="space-y-2" style={rise(i++)}>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Goals")}</h2>
              {r.goals.finished.length ? <ul className="space-y-1">{r.goals.finished.map((g) => <li key={g.id} className="text-[15px]">🏁 {g.title}</li>)}</ul> : null}
              {r.goals.furthest && r.goals.furthest.pct < 100 ? <p className="text-[14px] text-fg-muted">{t("Furthest along: {title}, {n}%", { title: r.goals.furthest.title, n: r.goals.furthest.pct })}</p> : null}
            </Card>
          ) : null}

          {r.focus.minutes ? (
            <Card className="space-y-1" style={rise(i++)}>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Focus")}</h2>
              <p className="text-[15px]">{t("{n} sessions across {days} days.", { n: r.focus.sessions, days: r.focus.days })}</p>
              {r.focus.bestDay ? <p className="text-[14px] text-fg-muted">{t("Best day: {date}, {min} minutes.", { date: fmt(r.focus.bestDay.date, { day: "numeric", month: "long" }), min: r.focus.bestDay.minutes })}</p> : null}
              {r.focus.longestRun > 1 ? <p className="text-[14px] text-fg-muted">{t("Longest run: {n} days in a row.", { n: r.focus.longestRun })}</p> : null}
            </Card>
          ) : null}

          {r.journal.days ? (
            <Card className="space-y-1" style={rise(i++)}>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Journal")}</h2>
              <p className="text-[15px]">{t("{n} days written.", { n: r.journal.days })}</p>
              {r.journal.avgMood !== null ? <p className="text-[14px] text-fg-muted">{t("Average mood {n} out of 5.", { n: r.journal.avgMood })}</p> : null}
              {r.journal.brightest ? <p className="text-[14px] text-fg-muted">{t("Brightest day: {date}.", { date: fmt(r.journal.brightest, { day: "numeric", month: "long" }) })}</p> : null}
            </Card>
          ) : null}

          {r.books.count ? (
            <Card className="space-y-1" style={rise(i++)}>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Library")}</h2>
              <p className="text-[15px]">{r.books.count === 1 ? t("1 finished.") : t("{n} finished.", { n: r.books.count })}</p>
              <p className="text-[14px] text-fg-muted">{r.books.titles.join(" · ")}</p>
            </Card>
          ) : null}

          {r.saved > 0 || r.chores.you > 0 ? (
            <Card className="space-y-1" style={rise(i++)}>
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Home")}</h2>
              {r.saved > 0 ? <p className="text-[15px]">{t("{amount} put into jars.", { amount: new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(r.saved) })}</p> : null}
              {r.chores.you > 0 || r.chores.them > 0 ? <p className="text-[14px] text-fg-muted">{t("Chores: you {you} points, others {them}.", { you: r.chores.you, them: r.chores.them })}</p> : null}
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
