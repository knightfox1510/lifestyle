import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DateJump } from "@/components/date-jump";
import { addDays } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { ScreenHero } from "@/components/blocks";
import { AreaNav } from "@/components/area-nav";
import { AREAS } from "@/modules/areas";
import { Card, EmptyState } from "@/components/ui";
import { loadBodyScreen } from "@/lib/body-screen";
import { dowOf, planCheckin, planToday, planWeekNo } from "@/lib/recomp";
import { CheckinCard } from "@/components/today/checkin-card";
import { SessionCard, WeekMusclesCard } from "@/components/body/training-cards";
import { loadTraining } from "@/lib/body-training";
import { PlanTodayCard } from "@/components/today/plan-card";
import { TakeItEasy } from "@/app/(app)/body/plan/plan-controls";
import { reasonLine, readinessWord } from "@/components/body-today";
import { loadDaySchedule } from "@/lib/day-schedule";
import { missedSession } from "@/lib/missed";
import { DoToday } from "@/components/workout/quick";
import { WorkoutLogCard } from "@/components/workout/today-log";
import { WalkNext } from "@/components/workout/walk-next";
import { localTime } from "@/lib/dates";
import { clock } from "@/modules/recomp/schedule";

const DOT: Record<string, string> = { breakfast: "var(--mint)", lunch: "var(--mint)", snack: "var(--mint)", dinner: "var(--mint)", walk: "var(--orange)", workout: "var(--accent)", steps: "var(--orange)", bed: "#5a9ef0", meeting: "var(--lilac)", logged: "var(--blue)" };

export const metadata = { title: "Body" };

const TONE = { ok: "text-fg-muted", good: "text-accent", bad: "text-danger" } as const;

/** A ring gauge: share of a target, with the number inside. */
function Ring({ pct, color, value, label }: { pct: number; color: string; value: string; label: string }) {
  const c = 2 * Math.PI * 26;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`${label} ${value}`}>
        <circle cx="34" cy="34" r="26" fill="none" stroke="rgb(255 255 255 / .16)" strokeWidth="7" />
        <circle cx="34" cy="34" r="26" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(Math.min(100, Math.max(0, pct)) / 100) * c} ${c}`} transform="rotate(-90 34 34)" />
        <text x="34" y={value.length > 4 ? 38 : 39} textAnchor="middle" className="fill-fg font-display" fontSize={value.length > 4 ? 12 : 15}>{value}</text>
      </svg>
      <span className="text-[12px] font-medium text-fg/80">{label}</span>
    </div>
  );
}

/**
 * Body: everything about your body today on one screen (its own tab). Readiness, sleep and steps up top, the one
 * thing to do next, calories and macros, the plan's session and meals, your body's day so far, and every number
 * against your usual, each opening its detail page.
 */
export default async function BodyScreen({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const session = await getSession();
  const t = await getT(session);
  const picked = (await searchParams).date;
  const b = await loadBodyScreen(session, picked && /^\d{4}-\d{2}-\d{2}$/.test(picked) && !Number.isNaN(Date.parse(picked)) ? picked : undefined);
  const now = b.plan && !b.past ? await planToday(session, session.userId) : null;
  const [training, plan] = await Promise.all([
    !b.past && (b.on.fit || b.plan) ? loadTraining(session, b.today, b.plan, b.session) : Promise.resolve(null),
    !b.past && (b.plan || b.on.food) ? loadDaySchedule(session, { today: b.today, plan: b.plan, session: b.session, doneToday: b.doneToday, stepsTarget: b.steps.target, stepsNow: b.steps.value, mealsAt: b.mealsAt, logged: b.logged }) : Promise.resolve(null),
  ]);
  // The weekly check-in lives here now (Sunday and Monday, until applied or dismissed).
  const checkinWeek = b.plan ? planWeekNo(b.plan, b.today) : 0;
  const checkin = !b.past && b.plan && [6, 0].includes(dowOf(b.today)) && !b.plan.checkins?.some((x) => x.week === checkinWeek) ? await planCheckin(session, b.plan, b.today) : null;
  const hm = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);
  const anything = b.on.food || b.on.wear || b.on.body || b.on.fit;
  if (!anything) return <EmptyState title={t("Nothing to show yet")}>{t("Turn on Steps & sleep, Body or the Food diary in Settings → Features.")}</EmptyState>;
  // "Next up" points at the day's next planned walk, not one long walk of its own.
  const [h, m] = localTime(new Date(), session.profile.timezone).split(":").map(Number);
  const walk = plan?.items.find((x) => x.kind === "walk" && !x.done && x.at + x.minutes >= h * 60 + m);
  const missed = !b.past && b.plan && b.on.fit ? await missedSession(session, b.plan, b.today) : null;
  const [first, ...then] = b.next.map((x) => (x.kind === "walk" && walk ? { ...x, title: t("Walk {n} min", { n: walk.minutes }), detail: `${clock(walk.at)} · ${x.detail}` } : x));
  const kcalPct = b.target.kcal ? Math.round((b.eaten.kcal / b.target.kcal) * 100) : null;
  const macro = (label: string, have: number, goal: number | null, color: string) => (
    <div key={label}>
      <div className="flex justify-between text-[12px]"><span className="text-fg-muted">{label}</span><span className="tabular-nums"><b className="font-medium">{have}</b>{goal ? <span className="text-fg-muted">/{goal} g</span> : <span className="text-fg-muted"> g</span>}</span></div>
      <div className="mt-0.5 h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full" style={{ width: `${goal ? Math.min(100, Math.round((have / goal) * 100)) : 0}%`, background: color }} /></div>
    </div>
  );

  const calories = b.on.food ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{b.past ? t("Calories") : t("Calories today")}</h2>
            <Link href={b.past ? `/food?date=${b.today}` : "/food"} className="text-[13px] font-medium text-accent">{t("Food diary")} →</Link>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="font-display text-[30px] leading-none tabular-nums">{b.eaten.kcal.toLocaleString("en-IN")}{b.target.kcal ? <span className="font-sans text-[14px] font-normal text-fg-muted"> / {b.target.kcal.toLocaleString("en-IN")} kcal</span> : <span className="font-sans text-[14px] font-normal text-fg-muted"> kcal</span>}</p>
            <dl className="flex gap-4 text-right text-[12px] tabular-nums">
              {b.target.kcal ? <div><dt className="text-fg-muted">{b.eaten.kcal > b.target.kcal ? t("over") : t("left")}</dt><dd className="text-[15px] font-semibold">{Math.abs(b.target.kcal - b.eaten.kcal).toLocaleString("en-IN")}</dd></div> : null}
              {b.burned !== null ? <div><dt className="text-fg-muted">{t("burned")}</dt><dd className="text-[15px] font-semibold">{b.burned.toLocaleString("en-IN")}</dd></div> : null}
            </dl>
          </div>
          {b.target.kcal ? <div className="h-2 rounded-full bg-surface-2"><div className="h-2 rounded-full" style={{ width: `${Math.min(100, kcalPct ?? 0)}%`, background: (kcalPct ?? 0) > 110 ? "var(--danger)" : "var(--orange)" }} /></div> : null}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {macro(t("Protein"), b.eaten.protein, b.target.protein, "var(--accent)")}
            {macro(t("Carbs"), b.eaten.carbs, b.target.carbs, "var(--blue)")}
            {macro(t("Fat"), b.eaten.fat, b.target.fat, "var(--yellow)")}
            {macro(t("Fibre"), b.eaten.fiber, b.target.fiber, "var(--lilac)")}
          </div>
        </>
  ) : null;

  const locale = `${session.profile.language ?? "en"}-IN`;
  const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const before = addDays(b.today, -1);
  const after = addDays(b.today, 1);
  const arrow = "pressable grid size-9 place-items-center rounded-full hover:bg-surface-2";
  return (
    <div className="space-y-4">
      <nav aria-label={t("Pick a day")} className="flex items-center justify-center gap-1 text-[14px]">
        <Link href={`/my-body?date=${before}`} scroll={false} className={arrow} aria-label={t("Previous day")}><ChevronLeft className="size-4" aria-hidden /></Link>
        <DateJump date={b.today} today={b.now} basePath="/my-body" label={!b.past ? t("Today") : b.today === addDays(b.now, -1) ? t("Yesterday") : dayName(b.today)} />
        {b.past ? <Link href={after === b.now ? "/my-body" : `/my-body?date=${after}`} scroll={false} className={arrow} aria-label={t("Next day")}><ChevronRight className="size-4" aria-hidden /></Link> : <span className="size-9" />}
      </nav>
      <ScreenHero
        kicker={b.ready ? `${t("Readiness")} ${b.ready.score}${b.stale && !b.past ? ` · ${t("from yesterday")}` : ""}` : undefined}
        title={b.past ? dayName(b.today) : b.ready ? readinessWord(b.ready.score, t) : t("Your body today")}
        subtitle={b.ready && !b.past ? (b.ready.reason && b.ready.reason.effect === "bad" ? reasonLine(b.ready.reason, t) : b.ready.score >= 70 ? t("A good day for a hard session.") : t("Train as planned, nothing heroic.")) : undefined}
      >
        <div className="mt-4 flex justify-start gap-5">
          {b.ready ? <Ring pct={b.ready.score} color="var(--yellow)" value={String(b.ready.score)} label={t("Readiness")} /> : null}
          {b.sleep !== null ? <Ring pct={(b.sleep / 420) * 100} color="#5a9ef0" value={hm(b.sleep).replace(" ", "")} label={b.stale ? (b.past ? t("Night before") : t("Yesterday")) : t("Sleep")} /> : null}
          {b.steps.value !== null || b.steps.target ? <Ring pct={b.steps.target ? ((b.steps.value ?? 0) / b.steps.target) * 100 : 0} color="var(--orange)" value={`${((b.steps.value ?? 0) / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}k`} label={t("Steps")} /> : null}
          {kcalPct !== null ? <Ring pct={kcalPct} color="var(--mint)" value={`${kcalPct}%`} label={t("Calories")} /> : null}
        </div>
      </ScreenHero>
      <AreaNav items={AREAS.body.filter((i) => !i.module || session.isShown(i.module)).map((i) => ({ href: i.href, label: t(i.label) }))} />

      {first && !b.past ? (
        <section aria-label={t("Next up")} className="rounded-[22px] bg-yellow p-4 text-yellow-ink">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-75">{t("Next up")}</p>
          <p className="font-display mt-1 text-[24px] leading-[1.05]">{first.title}</p>
          <p className="mt-1 text-[13px]">{first.detail}</p>
          {first.kind === "easy" && b.plan && !b.mode ? <div className="mt-3"><TakeItEasy ownerId={session.userId} date={b.today} /></div> : null}
          {first.kind === "walk" && b.on.fit ? <WalkNext key={walk?.at ?? "now"} ownerId={session.userId} date={b.today} minutes={walk?.minutes ?? first.minutes ?? 15} at={walk?.at ?? h * 60 + m} now={h * 60 + m} session={walk && b.session && walk.title === b.session.title ? b.session.title : null} canSkip={Boolean(b.plan && walk)} /> : null}
          {first.kind === "session" ? <Link href="/my-body/workout" className="mt-3 inline-block rounded-full bg-ink px-4 py-2.5 text-[14px] font-semibold text-cream">{t("Start")}</Link> : null}
          {then.length ? (
            <ul className="mt-3 space-y-1 border-t border-yellow-ink/15 pt-2 text-[13px]">
              {then.map((x) => <li key={x.kind}><span className="opacity-70">{t("Then")}:</span> <b className="font-semibold">{x.title}</b> · {x.detail}</li>)}
            </ul>
          ) : null}
        </section>
      ) : null}

      {b.on.fit ? <WorkoutLogCard key={b.today} title={b.past ? t("Workouts") : t("Workouts today")} items={b.workouts} lifted={b.liftedOnly && !b.past} liftedAt={b.lifting} addHref={b.past ? null : "/my-body/add"} /> : null}
      {b.past && b.liftedList.length ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">{t("Lifting")}</h2>
          <ul className="space-y-1.5">{b.liftedList.map((x) => <li key={x.exercise} className="text-[13.5px]"><span className="font-medium">{x.exercise}</span><span className="block text-[12px] tabular-nums text-fg-muted">{x.sets.join(" · ")}</span></li>)}</ul>
        </Card>
      ) : null}

      {plan && plan.items.length > 0 ? (
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">{t("Your day, planned")}</h2>
            <span className="text-[12px] text-fg-muted">{plan.calendar === "connected" ? (plan.meetings === 1 ? t("around 1 meeting") : plan.meetings ? t("around {n} meetings", { n: plan.meetings }) : t("no meetings today")) : null}</span>
          </div>
          {b.steps.target ? (
            <div className="space-y-1">
              <p className="text-[12.5px]">{t("Step goal {goal} · {done} done", { goal: b.steps.target.toLocaleString("en-IN"), done: (b.steps.value ?? 0).toLocaleString("en-IN") })}</p>
              <div className="h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full bg-orange" style={{ width: `${Math.min(100, Math.round(((b.steps.value ?? 0) / b.steps.target) * 100))}%` }} /></div>
              {b.sync ? <p className="text-[12px] text-fg-muted">{t("Phone last synced {when}", { when: b.sync.at })}{b.sync.old ? ` · ${t("open the Daybeat app to update")}` : ""}</p> : null}
            </div>
          ) : null}
          <ol className="space-y-1.5">
            {plan.items.map((x, i) => (
              <li key={`${x.kind}-${i}`} className={`flex items-start gap-3 ${x.done || x.workout ? "text-accent" : ""}`}>
                <span className="w-16 shrink-0 pt-0.5 text-right text-[12px] tabular-nums text-fg-muted">{clock(x.at)}</span>
                <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[x.kind] }} />
                <span className="min-w-0 flex-1 text-[13.5px]">
                  {x.kind === "workout" || (x.kind === "walk" && b.session && x.title === b.session.title) ? (
                    <Link href="/my-body/workout" className={`mb-0.5 flex items-center justify-between gap-2 rounded-2xl px-3 py-2 font-semibold ${x.done ? "is-done" : "bg-accent text-accent-fg"}`}><span>{x.done ? "✓ " : ""}{t(x.title, x.vars)}</span><span aria-hidden>›</span></Link>
                  ) : x.workout ? <a href="#workouts" className="font-medium underline decoration-border underline-offset-4">✓ {t(x.title, x.vars)}</a> : <span className="font-medium">{x.done ? "✓ " : ""}{t(x.title, x.vars)}</span>}
                  {!x.done && b.mealNames[x.kind] ? <span className="text-fg-muted"> · {b.mealNames[x.kind]}</span> : null}
                  {x.why ? <span className="text-fg-muted"> · {t(x.why, x.whyVars)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          {plan.calendar === "none" ? <p className="text-xs text-fg-muted">{t("Usual times for now.")} <Link href="/settings/calendar" className="font-medium text-accent">{t("Connect your calendar")}</Link> {t("to plan around your meetings.")}</p> : null}
          {plan.calendar === "error" ? <p className="text-xs text-fg-muted">{t("Couldn't read your calendar just now: usual times.")}</p> : null}
          {b.plan && !b.plan.setup.bedAt ? <p className="text-xs text-fg-muted"><Link href="/body/plan?edit=schedule" className="font-medium text-accent">{t("Set your wake, bed and gym times")}</Link></p> : null}
        </Card>
      ) : null}


      {checkin && b.plan ? <CheckinCard c={checkin} week={checkinWeek} record={null} ownerId={session.userId} canWrite t={t} /> : null}
      {missed ? <DoToday ownerId={session.userId} from={missed.date} label={t(missed.title)} /> : null}
      {b.past && b.eatenList.length ? (
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">{t("What you ate")}</h2>
          <ul className="space-y-1.5">{b.eatenList.map((x, i) => <li key={i} className="flex gap-3 text-[13.5px]"><span className="w-16 shrink-0 text-right text-[12px] tabular-nums text-fg-muted">{clock(Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3, 5)))}</span><span className="min-w-0 flex-1">{x.name}</span><span className="shrink-0 text-[12px] tabular-nums text-fg-muted">{x.kcal} kcal · {x.protein} g</span></li>)}</ul>
        </Card>
      ) : null}
      {b.session && training ? <SessionCard ownerId={session.userId} date={b.today} w={b.session} moves={training.moves} main={training.main} help={training.help} worked={training.worked} sex={training.sex} done={b.doneToday} t={t} /> : null}
      {b.plan && now && !b.past ? <PlanTodayCard plan={b.plan} now={now} ownerId={session.userId} canWrite canLogFood={b.on.food} t={t} bars={false} workout={false} top={calories} /> : calories ? <Card className="space-y-3">{calories}</Card> : null}
      {training && training.rows.length ? <WeekMusclesCard rows={training.rows} gaps={training.gaps} also={training.also} t={t} /> : null}


      {b.groups.map((g) => (
        <section key={g.title} aria-label={g.title} className="rounded-[22px] bg-surface px-4 pb-1 pt-3.5 shadow-[0_0_0_1px_var(--border)]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{t(g.title)}</h2>
            {g.note ? <span className="text-[12px] text-fg-muted">{g.note}</span> : null}
          </div>
          <ul>
            {g.rows.map((r) => (
              <li key={r.key} className="border-b border-border/60 last:border-0">
                <Link href={r.href} className="grid grid-cols-[96px_1fr_92px] items-center gap-2.5 py-2.5">
                  <span className="min-w-0"><span className="block text-[12px] text-fg-muted">{t(r.label)}</span><span className="font-display block truncate text-[19px] leading-tight tabular-nums">{r.value}</span></span>
                  {r.spark ? (
                    <svg viewBox="0 0 120 30" className="h-[30px] w-full" aria-hidden>
                      {r.spark.bandH ? <rect x="0" y={r.spark.bandY} width="120" height={r.spark.bandH} rx="4" fill="currentColor" className="text-accent" opacity=".14" /> : null}
                      <polyline points={r.spark.pts} fill="none" stroke="currentColor" className="text-accent" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : <span />}
                  <span className={`text-right text-[12px] leading-tight ${TONE[r.tone]}`}>{r.vs}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="px-1 text-[12px] text-fg-muted">{t("Lines show the last 14 days; the shaded band is your usual range. Tap a row for its page.")}</p>

    </div>
  );
}
