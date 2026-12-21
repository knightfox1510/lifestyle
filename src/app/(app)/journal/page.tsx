import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { addDays, todayIn } from "@/lib/dates";
import { Card, EmptyState } from "@/components/ui";
import { EntryForm } from "@/components/journal/entry-form";
import { YearPixels } from "@/components/journal/year-pixels";
import { dayNum } from "@/modules/goals/logic";
import { MOODS, journalDays, pixelStats, yearPixels } from "@/modules/goals/review";
import type { JournalEntry } from "@/lib/types";

export const metadata = { title: "Journal" };

export default async function JournalPage({ searchParams }: PageProps<"/journal">) {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const ownerId = session.subject.user_id;
  const isSelf = ownerId === session.userId;
  const sp = await searchParams;
  const thisYear = Number(today.slice(0, 4));
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today ? sp.date : today;
  const yParam = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : Number(date.slice(0, 4));
  const year = Math.min(Math.max(yParam, thisYear - 5), thisYear);

  const [{ data: entryRows }, { data: moodRows }, { data: one }, { data: recentRows }] = await Promise.all([
    session.supabase.from("journal_entries").select("entry_date, body, mood").eq("owner_id", ownerId).gte("entry_date", `${year}-01-01`).lte("entry_date", `${year}-12-31`),
    session.supabase.from("daily_checkins").select("checkin_date, mood").eq("owner_id", ownerId).gte("checkin_date", `${year}-01-01`).lte("checkin_date", `${year}-12-31`),
    session.supabase.from("journal_entries").select("*").eq("owner_id", ownerId).eq("entry_date", date).maybeSingle(),
    session.supabase.from("journal_entries").select("*").eq("owner_id", ownerId).neq("body", "").order("entry_date", { ascending: false }).limit(8),
  ]);
  const entry = (one ?? null) as JournalEntry | null;
  const days = journalDays((entryRows ?? []) as { entry_date: string; body: string; mood: number | null }[], (moodRows ?? []) as { checkin_date: string; mood: number | null }[]);
  const grid = yearPixels(year, days, today);
  const stats = pixelStats(grid);
  const recent = ((recentRows ?? []) as JournalEntry[]).filter((e) => e.entry_date !== date);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  const dayLabel = date === today ? t("Today") : fmt(date, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Your {year} in pixels", { year })}</h2>
          <div className="flex items-center gap-1 text-fg-muted">
            <Link href={`/journal?year=${year - 1}`} scroll={false} aria-label={t("Previous year")} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden /></Link>
            {year < thisYear ? <Link href={`/journal?year=${year + 1}`} scroll={false} aria-label={t("Next year")} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface-2"><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-8" aria-hidden />}
          </div>
        </div>
        <YearPixels grid={grid} year={year} selected={date} t={t} locale={locale} />
        <p className="text-[13px] text-fg-muted tabular">
          {stats.logged ? t("{n} days logged", { n: stats.logged }) : t("Nothing logged yet")}
          {stats.average !== null ? ` · ${t("average mood {n} of 5", { n: stats.average })}` : ""}
          {stats.longestRun > 1 ? ` · ${t("longest run {n} days", { n: stats.longestRun })}` : ""}
        </p>
      </Card>

      <Card tone="lilac" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/journal?date=${addDays(date, -1)}`} scroll={false} aria-label={t("Previous day")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronLeft className="size-4" aria-hidden /></Link>
          <div className="text-center">
            <h2 className="text-[17px] font-semibold">{dayLabel}</h2>
            {date !== today ? <p className="text-[12px] text-fg-muted">{fmt(date, { year: "numeric", month: "short", day: "numeric" })}</p> : <p className="text-[12px] text-fg-muted">{fmt(date, { weekday: "long", day: "numeric", month: "long" })}</p>}
          </div>
          {date < today ? (
            <Link href={`/journal?date=${addDays(date, 1)}`} scroll={false} aria-label={t("Next day")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><ChevronRight className="size-4" aria-hidden /></Link>
          ) : (
            <span className="size-9" aria-hidden />
          )}
        </div>
        <EntryForm key={date} date={date} initialBody={entry?.body ?? ""} initialMood={entry?.mood ?? null} canWrite={isSelf} dayIndex={dayNum(date)} />
      </Card>


      {recent.length ? (
        <Card className="space-y-3">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Recent entries")}</h2>
          <ul className="divide-y divide-border">
            {recent.map((e) => (
              <li key={e.id}>
                <Link href={`/journal?date=${e.entry_date}`} scroll={false} className="block py-3">
                  <p className="flex items-center gap-2 text-[12px] text-fg-muted">
                    {e.mood ? <span aria-label={t(MOODS[e.mood - 1].label)}>{MOODS[e.mood - 1].emoji}</span> : null}
                    {fmt(e.entry_date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[15px]">{e.body}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : !entry && stats.logged === 0 ? (
        <EmptyState title={t("Start with one line")}>{t("Tap how today felt and write a sentence. In a few weeks your year starts to show its colours.")}</EmptyState>
      ) : null}
    </div>
  );
}
