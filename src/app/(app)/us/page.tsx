import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, EmptyState, cx } from "@/components/ui";
import { shortDate } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { ScreenHero } from "@/components/blocks";
import { activityFor } from "@/lib/engagement";
import { butterflies, plant, weeklyChallenge, type Challenge } from "@/modules/engagement/together";
import { Garden } from "@/components/us/garden";
import { KIND_META } from "@/modules/fitness/meta";
import { goalDays } from "@/modules/fitness/goals";
import { loadRecap } from "@/lib/us-recap";

export const metadata = { title: "Our week" };

/** "Our week": both of you side by side (only what you share), the joint goal, what you watched, and what's coming up. */
export default async function UsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  const { week: w } = await searchParams;
  const r = await loadRecap(session, w === "last" ? "last" : w === "this" ? "this" : undefined);
  const t = await getT(session);
  const range = `${shortDate(r.week.start)} – ${shortDate(r.week.end)}`;
  const solo = r.people.length < 2;
  // The garden: each person's logged days (dates only, as the streak uses).
  const acts = await Promise.all(r.people.map((p) => activityFor(session, p.id, r.today)));
  const plants = r.people.map((p, i) => plant(p.name, acts[i].dates, r.today));
  const flutter = acts.length >= 2 ? butterflies(acts[0].dates, acts[1].dates, r.today) : 0;
  // Quiet mode on any day of the week pauses the challenge for both.
  const pausedNames = r.people.filter((p, i) => [...acts[i].quiet].some((d) => d >= r.week.start && d <= r.week.end)).map((p) => p.name);
  const challenge = weeklyChallenge(r.people.map((p) => ({ name: p.name, closedDays: p.closedDays, workouts: p.workouts?.sessions ?? null, steps: p.steps })), r.week.start);

  return (
    <div className="space-y-4">
      <ScreenHero title={r.week.last ? t("Last week, together") : t("Our week")} subtitle={range} />
      <div className="flex gap-1.5 text-[14px] font-semibold">
        <Link href="/us?week=this" className={cx("pressable rounded-full px-4 py-2", !r.week.last ? "bg-ink text-cream" : "bg-surface-2 text-fg-muted")}>{t("This week")}</Link>
        <Link href="/us?week=last" className={cx("pressable rounded-full px-4 py-2", r.week.last ? "bg-ink text-cream" : "bg-surface-2 text-fg-muted")}>{t("Last week")}</Link>
      </div>

      {challenge && pausedNames.length ? (
        <section className="rounded-[22px] bg-lilac p-4 text-ink">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-80">{t("This week's challenge")}</p>
          <p className="font-display mt-1 text-[22px] leading-tight">{t("Paused: {names} taking a break", { names: pausedNames.join(" & ") })}</p>
          <p className="mt-1 text-[13px] opacity-80">{t("It picks up again next week.")}</p>
        </section>
      ) : challenge ? (
        <ChallengeCard c={challenge} t={t} last={r.week.last} />
      ) : !solo ? (
        <Link href="/settings/sharing" className="pressable block rounded-[22px] border-[1.5px] border-dashed border-border px-4 py-3 text-[14px]">
          <b>{t("A weekly challenge for two")}</b> <span className="text-fg-muted">{t("needs you both to share your day, workouts or steps with each other. Set it up in Sharing →")}</span>
        </Link>
      ) : null}

      <section className="space-y-1.5">
        <h2 className="text-[13px] font-semibold">{t("Our garden")}</h2>
        <Garden plants={plants} flutter={flutter} />
        <p className="text-[12px] text-fg-muted">{t("Each plant grows with the days you log this year; flowers are the last two weeks; butterflies are days you both logged.")}{plants.some((p) => p.wilting) ? ` ${t("A drooping plant just needs a day logged.")}` : ""}</p>
      </section>

      {r.highlights.length ? (
        <Card tone="orange" className="space-y-1.5 bg-accent-soft/40">
          {r.highlights.map((h) => <p key={h} className="text-[15px]">{h}</p>)}
        </Card>
      ) : (
        <EmptyState title="A quiet week so far">Close your days, log workouts and tick off shows, and the highlights show up here.</EmptyState>
      )}

      <div className={cx("grid gap-3", !solo && "sm:grid-cols-2")}>
        {r.people.map((p) => (
          <Card key={p.id} className="space-y-2 !p-4">
            <p className="font-semibold">{p.name}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-xs text-fg-muted">Days closed</dt><dd className="text-lg font-semibold tabular-nums">{p.closedDays ?? "—"}<span className="text-xs font-normal text-fg-muted"> / {r.week.days}</span></dd></div>
              <div><dt className="text-xs text-fg-muted">Workouts</dt><dd className="text-lg font-semibold tabular-nums">{p.workouts ? p.workouts.sessions : "—"}{p.workouts?.minutes ? <span className="text-xs font-normal text-fg-muted"> · {p.workouts.minutes} min</span> : null}</dd></div>
              {p.steps != null ? <div><dt className="text-xs text-fg-muted">Steps</dt><dd className="text-lg font-semibold tabular-nums">{p.steps.toLocaleString("en-IN")}</dd></div> : null}
              <div><dt className="text-xs text-fg-muted">Cheers sent</dt><dd className="text-lg font-semibold tabular-nums">{p.cheersSent}</dd></div>
            </dl>
            {p.goals?.length && p.logs ? (
              <ul className="space-y-0.5 text-sm">
                {p.goals.map((g) => {
                  const n = goalDays(g, p.logs!, r.week.start, r.week.end).size;
                  return (
                    <li key={g.kind} className={cx(n >= g.times_per_week ? "text-accent" : "text-fg-muted")}>
                      {g.kind === "any" ? "💪 Any workout" : `${KIND_META[g.kind].icon} ${KIND_META[g.kind].label}`} {n}/{g.times_per_week}{n >= g.times_per_week ? " ✓" : ""}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {p.closedDays == null && p.workouts == null ? <p className="text-xs text-fg-muted">{p.name} doesn&apos;t share their day or workouts with you.</p> : null}
          </Card>
        ))}
      </div>

      {!solo && r.bothClosed != null ? (
        <Card className="!p-4">
          <p className="text-sm font-semibold">Joint goal: both close 5 days</p>
          <div className="mt-2 flex gap-1" aria-label={`${r.bothClosed} of 5`}>
            {Array.from({ length: 5 }, (_, i) => <span key={i} className={cx("h-2.5 flex-1 rounded-full", i < r.bothClosed! ? "bg-accent" : "bg-surface-2")} />)}
          </div>
        </Card>
      ) : null}

      {r.watched.together.length || r.watched.finished.length ? (
        <Card className="space-y-1 !p-4 text-sm">
          <p className="font-semibold">🎬 Watching</p>
          {r.watched.together.map((x) => <p key={x.title}>{x.title}{x.where ? <span className="text-fg-muted"> · {x.where}</span> : null}</p>)}
          {r.watched.finished.length ? <p className="text-fg-muted">Finished: {r.watched.finished.join(", ")}</p> : null}
          <Link href="/watchlist" className="text-xs text-accent">Open the watchlist →</Link>
        </Card>
      ) : null}

      {r.upcoming.length ? (
        <Card className="space-y-1 !p-4 text-sm">
          <p className="font-semibold">🎁 Coming up</p>
          {r.upcoming.map((o) => <p key={o.title + o.on}>{o.title} <span className="text-fg-muted">· {o.on === r.today ? "today" : shortDate(o.on)}</span></p>)}
        </Card>
      ) : null}

      <p className="text-xs text-fg-muted">Only what each of you shares is shown. The private log never appears here.</p>
    </div>
  );
}

const CHALLENGE_TITLE: Record<Challenge["kind"], string> = {
  closed: "Close {n} days between you",
  workouts: "{n} workouts between you",
  steps: "{n} steps between you",
};

/** This week's shared challenge: one bar, each person's share in their colour, and a small reward together. */
function ChallengeCard({ c, t, last }: { c: Challenge; t: (k: string, v?: Record<string, string | number>) => string; last: boolean }) {
  const fmt = (n: number) => n.toLocaleString("en-IN");
  const colors = ["var(--orange)", "var(--lilac)"];
  return (
    <section className={cx("rounded-[22px] p-4", c.done ? "bg-green text-cream" : "bg-yellow text-ink")}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-80">{last ? t("Last week's challenge") : t("This week's challenge")}</p>
      <p className="font-display mt-1 text-[24px] leading-tight">{t(CHALLENGE_TITLE[c.kind], { n: fmt(c.target) })}<span className="text-orange">.</span></p>
      <div className="mt-3 flex h-3.5 overflow-hidden rounded-full bg-ink/15" role="img" aria-label={t("{total} of {target}", { total: fmt(c.total), target: fmt(c.target) })}>
        {c.parts.map((p, i) => (
          <span key={p.name} className="block h-full origin-left [animation:grow-x_.9s_cubic-bezier(.3,.8,.3,1)_both]" style={{ width: `${Math.min(100, (p.value / c.target) * 100)}%`, background: colors[i], animationDelay: `${i * 200}ms` }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[13px]">
        {c.parts.map((p, i) => <span key={p.name} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: colors[i] }} aria-hidden />{p.name} <b className="tabular-nums">{fmt(p.value)}</b></span>)}
        <span className="tabular-nums font-semibold">{fmt(c.total)} / {fmt(c.target)}</span>
      </div>
      <p className="mt-3 rounded-2xl bg-ink/10 px-3 py-2 text-[13px]">{c.done ? "🎉 " : "🎁 "}<b>{c.done ? t("Done! Your reward:") : t("The reward:")}</b> {t(c.reward)}</p>
    </section>
  );
}
