import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { Block, InkCard, ScreenHero, StatChips } from "@/components/blocks";
import { Card } from "@/components/ui";
import { HubList } from "@/components/hub";
import { ReflectionForm } from "@/components/goals/review";
import { AREA_BY_KEY } from "@/modules/goals/logic";
import { MOODS, addDays, journalDays, reviewWeek, weekDays, weekStart } from "@/modules/goals/review";
import type { FocusSession, JournalEntry, Task, WeeklyReflection } from "@/lib/types";
import { weekHealth } from "@/lib/week-health";
import { nextWeekPlan } from "@/modules/planner/next-week";
import { loadPlan } from "@/lib/recomp";
import { PlanNextWeek } from "@/components/goals/plan-next-week";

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
  // Body and health for the week (yours only), and tick-box targets for the next one.
  const health = isSelf ? await weekHealth(session, start, today).catch(() => null) : null;
  // With a body plan, training and protein are already set there, so they aren't suggested again.
  const bodyPlan = health && start === thisWeek && session.isShown("body_recomp") ? await loadPlan(session, ownerId) : null;
  const plan = health && start === thisWeek ? nextWeekPlan({ ...health, planned: Boolean(bodyPlan) }) : [];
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

      <ScreenHero inline kicker={`${t("Weekly review")} · ${range}`} title={headline} subtitle={lede} height={140} />

      <StatChips
        items={[
          { tone: "blue", value: String(r.stepsDone), label: t("Steps ticked") },
          { tone: "green", value: String(r.tasksDone), label: t("Tasks done") },
          { tone: "lilac", value: String(r.focus.minutes), label: t("Focus minutes") },
        ]}
      />

      {r.goalsFinished.length ? (
        <Block tone="green" style={rise(i++)}>
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-85">{t("Goals finished")}</p>
          <ul className="mt-2 space-y-1">
            {r.goalsFinished.map((g) => <li key={g.id} className="font-display text-[20px] leading-tight">🏔️ {g.title}</li>)}
          </ul>
        </Block>
      ) : null}

      <Card className="space-y-3" style={rise(i++)}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Focus")}</h2>
          <p className="text-[13px] text-fg-muted tabular">{t("{days} of 7 days", { days: r.focus.emberDays })}</p>
        </div>
        <ol className="flex items-end justify-between gap-2" aria-label={t("Minutes focused each day this week")}>
          {r.focus.perDay.map((d) => (
            <li key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="block w-full max-w-9 rounded-full" role="img" aria-label={t("{n} min", { n: d.minutes })} style={{ height: `${10 + (d.minutes / peak) * 38}px`, background: d.minutes ? "var(--lilac)" : "var(--surface-2)", opacity: d.minutes ? 0.55 + 0.45 * (d.minutes / peak) : 1 }} />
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
        <InkCard kicker={t("Coming up next week")}>
          <ul className="space-y-1.5">
            {r.nextWeek.slice(0, 5).map((n) => (
              <li key={n.id} className="flex items-baseline justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-[15px]">
                <span className="min-w-0"><span className="block truncate">{n.title}</span><span className="block truncate text-[12px] text-fg-muted">{n.goalTitle}</span></span>
                <span className="shrink-0 text-[13px] text-fg-muted">{fmt(n.due, { weekday: "short", day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        </InkCard>
      ) : null}

      <Link href={`/plan/recap?year=${today.slice(0, 4)}`} className="pressable flex items-center justify-between rounded-[20px] bg-surface px-4 py-3.5 text-[15px] shadow-[0_0_0_1px_var(--border)] hover:bg-surface-2/50">
        <span>{t("Your {year} in review", { year: today.slice(0, 4) })}</span>
        <ChevronRight className="size-4 text-fg-muted" aria-hidden />
      </Link>

      {health ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Body and health")}</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              [t("lifting days"), health.liftDays],
              [t("workouts"), health.workouts],
              [t("protein days"), health.proteinDays],
              [t("water days"), health.waterDays],
              [t("days closed"), health.closedDays],
              [t("kg this week"), health.weightChange === null ? null : `${health.weightChange > 0 ? "+" : ""}${health.weightChange}`],
            ].filter(([, v]) => v !== null).map(([label, v]) => (
              <div key={String(label)} className="rounded-xl bg-surface-2 px-2 py-2">
                <dd className="font-display text-[22px] leading-none tabular-nums">{v}</dd>
                <dt className="mt-1 text-[12px] text-fg-muted">{label}</dt>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      {plan.length && session.isModuleEnabled("goals") ? (
        <InkCard kicker={t("Plan next week")}>
          <PlanNextWeek week={start} items={plan} />
        </InkCard>
      ) : null}

      <ReflectionForm key={start} week={start} win={reflection?.win ?? ""} nextFocus={reflection?.next_focus ?? ""} canWrite={isSelf} />
      <p className="sr-only">{weekDays(start).join(", ")}</p>

      {/* Every look back in one place: the week, the month, the year. */}
      {isSelf ? (
        <HubList
          title={t("More looking back")}
          items={[
            { href: "/digest/wrap", name: t("Your week"), hint: t("Streaks, doses, water and cheers") },
            ...(session.isShown("body_recomp") ? [{ href: "/body/recap", name: t("Your month in body"), hint: t("Weight, strength and what moved it") }] : []),
            ...(session.isShown("fitness") ? [{ href: "/fitness/year", name: t("Your year of movement"), hint: t("Sessions, active days and records") }] : []),
            ...(session.isShown("journal") ? [{ href: "/journal", name: t("Year in pixels"), hint: t("Your moods across the year") }] : []),
            { href: `/plan/recap?year=${start.slice(0, 4)}`, name: t("Your {year} in review", { year: start.slice(0, 4) }), hint: t("Goals, steps and the year's highlights") },
            ...(session.members.length > 1 ? [{ href: "/us", name: t("Our week together"), hint: t("Both of you side by side: days closed, workouts, shows") }] : []),
          ]}
        />
      ) : null}
    </div>
  );
}
