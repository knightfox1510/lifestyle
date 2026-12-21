import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Card, EmptyState } from "@/components/ui";
import { AddItemForm, DoneRow, ReadingCard, WantRow, type ReadingRow } from "@/components/library/library-ui";
import { Shelf } from "@/components/library/shelf";
import { KIND_BY_KEY, averageRating, finishEta, finishedIn, pagesPerDay, readPct } from "@/modules/library/logic";
import type { LibraryItem } from "@/lib/types";

export const metadata = { title: "Library" };

export default async function LibraryPage() {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const year = Number(today.slice(0, 4));
  const locale = `${session.profile.language ?? "en"}-IN`;
  const ownerId = session.subject.user_id;
  const isSelf = ownerId === session.userId;
  const canWrite = isSelf || session.accessTo("library", ownerId) === "write";

  const [{ data }, goals] = await Promise.all([
    session.supabase.from("library_items").select("*").eq("owner_id", ownerId).order("created_at", { ascending: false }),
    loadGoals(session),
  ]);
  const items = (data ?? []) as LibraryItem[];
  const goalName = new Map(goals.map((g) => [g.goal.id, g.goal.title]));
  const fmt = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const fmtFull = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  const reading = items.filter((i) => i.status === "reading");
  const want = items.filter((i) => i.status === "want");
  const shelf = finishedIn(items, year);
  const earlier = items.filter((i) => i.status === "done" && !shelf.includes(i)).sort((a, b) => (b.finished_on ?? "").localeCompare(a.finished_on ?? "")).slice(0, 10);
  const avg = averageRating(shelf);
  const row = (i: LibraryItem): ReadingRow => ({
    id: i.id, title: i.title, author: i.author, emoji: KIND_BY_KEY[i.kind].emoji, unit: KIND_BY_KEY[i.kind].unit, page: i.current_page, total: i.total_pages,
    pct: readPct(i), pace: pagesPerDay(i, today), eta: finishEta(i, today), goalTitle: i.goal_id ? (goalName.get(i.goal_id) ?? null) : null,
  });

  return (
    <div className="space-y-5">
      {shelf.length ? (
        <Card tone="lilac" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Finished in {year}", { year })}</h2>
            <p className="text-[13px] text-fg-muted tabular">{shelf.length === 1 ? t("1 finished") : t("{n} finished", { n: shelf.length })}{avg !== null ? ` · ${t("average {n} stars", { n: avg })}` : ""}</p>
          </div>
          <Shelf items={shelf} label={t("{n} finished in {year}", { n: shelf.length, year })} />
        </Card>
      ) : null}

      {reading.length ? (
        <div className="space-y-3">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Reading now")}</h2>
          {reading.map((i) => {
            const r = row(i);
            return <ReadingCard key={i.id} row={r} canWrite={canWrite} etaText={r.eta ? fmt(r.eta) : null} />;
          })}
        </div>
      ) : null}

      {canWrite ? <AddItemForm goals={goals.filter((g) => g.canWrite && g.goal.status !== "done").map((g) => ({ id: g.goal.id, title: g.goal.title }))} /> : null}

      {want.length ? (
        <div className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Want to read")}</h2>
          {want.map((i) => <WantRow key={i.id} id={i.id} title={i.title} author={i.author} emoji={KIND_BY_KEY[i.kind].emoji} total={i.total_pages} unit={KIND_BY_KEY[i.kind].unit} canWrite={canWrite} canDelete={isSelf} />)}
        </div>
      ) : null}

      {shelf.length || earlier.length ? (
        <Card className="space-y-1">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Finished")}</h2>
          <div className="divide-y divide-border">
            {[...shelf].reverse().concat(earlier).map((i) => (
              <DoneRow key={i.id} id={i.id} title={i.title} author={i.author} emoji={KIND_BY_KEY[i.kind].emoji} rating={i.rating} finished={i.finished_on ? fmtFull(i.finished_on) : ""} canWrite={canWrite} />
            ))}
          </div>
        </Card>
      ) : null}

      {items.length === 0 ? <EmptyState title={t("What's on your reading list?")}>{t("Add a book you're reading or want to read. Log pages as you go, and your finished books line up on a shelf for the year.")}</EmptyState> : null}
    </div>
  );
}
