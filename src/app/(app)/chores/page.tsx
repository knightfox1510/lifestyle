import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { Card, EmptyState } from "@/components/ui";
import { AddChoreForm, ChoreAdmin, ChoreItem, RecentRow, type ChoreRow } from "@/components/chores/chores-ui";
import { bucket, dueIn, fairness, sortChores, weekTally } from "@/modules/chores/logic";
import { addDays, weekStart } from "@/modules/goals/review";
import type { Chore, ChoreLog } from "@/lib/types";

export const metadata = { title: "Chores" };

export default async function ChoresPage() {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const since = addDays(weekStart(today), -7);
  const [{ data: cs }, { data: ls }] = await Promise.all([
    session.supabase.from("chores").select("*").is("archived_at", null),
    session.supabase.from("chore_log").select("*").gte("done_on", since).order("created_at", { ascending: false }).limit(200),
  ]);
  const chores = sortChores((cs ?? []) as Chore[]);
  const log = (ls ?? []) as ChoreLog[];
  const members = session.members;
  const ids = members.map((m) => m.user_id);
  const name = (uid: string | null) => (uid === session.userId ? t("You") : (members.find((m) => m.user_id === uid)?.display_name ?? t("Someone")));
  const tally = weekTally(log, ids, today);
  const fair = fairness(tally);
  const peak = Math.max(1, ...tally.map((x) => x.points));
  const chorName = new Map(chores.map((c) => [c.id, c.name]));
  const fmtDay = (d: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const everyLabel = (n: number) => (n === 1 ? t("every day") : n === 7 ? t("every week") : t("every {n} days", { n }));

  const row = (c: Chore): ChoreRow => {
    const d = dueIn(c, today);
    return {
      id: c.id, name: c.name, emoji: c.emoji ?? "🧹", points: c.points, every: c.every_days, everyLabel: everyLabel(c.every_days),
      due: d < 0 ? t("{n} days overdue", { n: -d }) : d === 0 ? t("Due today") : d === 1 ? t("Due tomorrow") : t("Due {date}", { date: fmtDay(c.next_due_on) }),
      overdue: d < 0, turn: c.assign === "alternate" && c.assigned_to ? name(c.assigned_to) : null, mine: c.assigned_to === session.userId,
    };
  };
  const groups: { key: "overdue" | "today" | "week" | "later"; title: string }[] = [
    { key: "overdue", title: t("Overdue") },
    { key: "today", title: t("Today") },
    { key: "week", title: t("This week") },
    { key: "later", title: t("Later") },
  ];
  const recent = log.slice(0, 6);

  return (
    <div className="space-y-5">
      <Card tone="blue" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("This week")}</h2>
          <p className="text-[13px] text-fg-muted">
            {fair.state === "none" ? t("Nothing done yet") : fair.state === "even" ? t("Nicely even") : t("{leader} is {n} points ahead", { leader: name(fair.leader!), n: fair.gap })}
          </p>
        </div>
        <ul className="space-y-2.5">
          {tally.map((x) => (
            <li key={x.userId} className="space-y-1">
              <div className="flex items-baseline justify-between text-[14px]">
                <span>{name(x.userId)}</span>
                <span className="text-fg-muted tabular">{x.points === 1 ? t("1 point") : t("{n} points", { n: x.points })} · {x.count === 1 ? t("1 chore") : t("{n} chores", { n: x.count })}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={t("{name}: {n} points", { name: name(x.userId), n: x.points })}>
                <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${(x.points / peak) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {chores.length === 0 ? (
        <EmptyState title={t("No chores yet")}>{t("Add the jobs that keep the house running, how often they come round and how big they are. Whoever does one earns the points.")}</EmptyState>
      ) : (
        groups.map((g) => {
          const list = chores.filter((c) => bucket(c, today) === g.key);
          if (!list.length) return null;
          return (
            <div key={g.key} className="space-y-2">
              <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{g.title}</h2>
              {list.map((c) => <ChoreItem key={c.id} row={row(c)} />)}
            </div>
          );
        })
      )}

      <AddChoreForm canAlternate={members.length > 1} />

      {recent.length ? (
        <Card className="space-y-1">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Recently done")}</h2>
          <ul className="divide-y divide-border">
            {recent.map((l) => <RecentRow key={l.id} logId={l.id} chore={chorName.get(l.chore_id) ?? t("A chore")} who={name(l.done_by)} when={fmtDay(l.done_on)} points={l.points} mine={l.done_by === session.userId} />)}
          </ul>
        </Card>
      ) : null}

      {chores.length ? (
        <details className="text-[14px]">
          <summary className="cursor-pointer text-fg-muted hover:text-fg">{t("Manage chores")}</summary>
          <div className="mt-2 divide-y divide-border">{chores.map((c) => <ChoreAdmin key={c.id} id={c.id} name={c.name} />)}</div>
        </details>
      ) : null}
    </div>
  );
}
