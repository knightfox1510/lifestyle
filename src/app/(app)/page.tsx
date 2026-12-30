import { Suspense } from "react";
import Link from "next/link";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { DEFAULT_WIDGETS, WIDGET_BY_KEY, WIDGET_GROUPS, groupOf } from "@/modules/widgets";
import type { UserWidget, WidgetSize } from "@/lib/types";
import { Widget, WidgetSkeleton } from "@/components/widgets";
import { InstallPrompt } from "@/components/install-prompt";
import { getT } from "@/lib/i18n/server";
import { addDays, localDate, localTime, startOfLocalDayIso, todayIn } from "@/lib/dates";
import { DateJump } from "@/components/date-jump";
import { buttonClass, cx } from "@/components/ui";
import { loadDays, waterSettings } from "@/lib/today";
import { waterAccess } from "@/lib/water";
import { WaterButtons } from "@/components/water-buttons";
import { finishWelcome } from "./welcome/actions";
import { loadCoachCheckin } from "@/lib/coach";
import { CoachCheckinCard } from "@/components/today/coach-checkin";
import { DayNote, ReopenDayButton } from "@/components/today/day-close";
import { PillIcon } from "@/components/pill-icon";
import { MEAL_META } from "@/modules/food/meta";
import { jointWeek, partnerHint } from "@/modules/engagement/us";
import { activityFor, checkMilestones, recentCheers } from "@/lib/engagement";
import { restDay } from "@/lib/streak";
import { RingWatch } from "@/components/today/ring-watch";
import { SetupCard } from "@/components/today/setup-card";
import { setupChecklist } from "@/lib/setup-checklist";
import { loadTidy } from "@/lib/tidy";
import { TidyCard } from "@/components/today/tidy-card";
import { QuietBanner } from "@/components/quiet-controls";
import { loadRoutines, type Routine } from "@/lib/routines";
import { RoutineRunner } from "@/components/routines/runner";
import { isComplete, routinesNow } from "@/modules/routines";
import { perfectWeek } from "@/modules/engagement/rings";
import { dayScore, missedOn, nextUp, withTasks } from "@/modules/engagement/rings";
import { DayBars, WeekStrip } from "@/components/today/day-views";
import { NextUp } from "@/components/today/next-up";
import { PartnerCard } from "@/components/today/partner-card";
import { PlannedTestsCard } from "@/components/today/planned-tests-card";
import { MedsCard } from "@/components/today/meds-card";
import { buildMedsCard } from "@/modules/medicines/today-card";
import { FutureDay } from "@/components/today/future-day";
import type { PlannedTest } from "@/modules/medical/planned";
import { Celebrate } from "@/components/today/celebrate";
import { cookies } from "next/headers";
import { TodaySky } from "@/components/today/sky";
import { MoreCards } from "@/components/today/more-cards";
import { FESTIVE_COOKIE, festivalOn, isFestival } from "@/modules/today/festival";
import { DayStrip } from "@/components/today/day-strip";
import { DayLogCard } from "@/components/today/day-log-card";
import { loadDayLog } from "@/lib/day-log";
import { loadThisWeek } from "@/lib/this-week";
import { ThisWeekCard } from "@/components/today/this-week-card";
import { loadPlan } from "@/lib/recomp";
import { loadBodyToday } from "@/lib/body-today";
import { BodyLine } from "@/components/body-today";
import { DAY_RANGE_COOKIE, dayRange, type DayRangeMode } from "@/modules/day-range";
import { fillRows } from "@/modules/widgets";
import { DayBlocks, blocksFor } from "@/components/today/blocks";
import { SipButton } from "@/components/today/sip-button";
import { loadMeetings, type MeetingsResult } from "@/lib/calendar/feed";
import { busyBlocks, freeBlocks } from "@/modules/calendar/day";
import { readiness } from "@/modules/body/recomp";
import { YearCard } from "@/components/today/year-card";
import { loadGoals } from "@/lib/goals";
import { AREA_BY_KEY, dueLabel, nextMilestones, overallProgress } from "@/modules/goals/logic";
import { minutesOn } from "@/modules/goals/plan";
import type { FocusSession, Task } from "@/lib/types";
import { SettingsText } from "@/components/settings-text";
import { TodayMotivation } from "@/components/today/motivation";
import { mondayOf, motivationData, todaysLine } from "@/lib/motivation";

/** Sunday from 5 pm, or Monday morning: time for the weekly review. */
function reviewTime(today: string, hour: number) {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  return (dow === 0 && hour >= 17) || (dow === 1 && hour < 12);
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const session = await getSession();
  const t = await getT(session);
  const subject = session.subject;
  const isSelf = subject.user_id === session.userId;
  const tz = session.profile.timezone;
  const today = todayIn(tz);
  // ?date= shows an earlier day (up to a year back) to look at and catch up on, or a day ahead (up to 60 days) to
  // see what's planned.
  const { date: dParam, sky: skyParam } = await searchParams;
  const asked = typeof dParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dParam) ? dParam : today;
  if (asked > today) return <AheadView session={session} date={asked > addDays(today, 60) ? addDays(today, 60) : asked} today={today} t={t} />;
  const viewDate = asked < addDays(today, -365) ? addDays(today, -365) : asked;
  const past = viewDate < today;
  // Festival skies (only if turned on in Settings: the banner is for your own motivation). ?sky=diwali or ?sky=christmas previews one any day.
  const festiveOn = (await cookies()).get(FESTIVE_COOKIE)?.value === "on";
  const dayRangeMode: DayRangeMode = (await cookies()).get(DAY_RANGE_COOKIE)?.value === "full" ? "full" : "day";
  const festival = isFestival(skyParam) ? skyParam : festiveOn ? festivalOn(viewDate) : null;
  const now = past ? "23:59" : localTime(new Date(), tz);
  const locale = `${session.profile.language ?? "en"}-IN`;
  const can = (m: string) => session.isShown(m) && session.accessTo(m, subject.user_id) !== "none";

  // Things that don't depend on each other start together, so Today waits for the slowest, not the sum.
  // The year card: only on your own, current day, and only if Goals is on.
  const showYear = isSelf && !past && can("goals");
  const yearP = showYear
    ? Promise.all([
        loadGoals(session),
        session.supabase.from("tasks").select("id, done_at, title, planned_start, est_minutes, goal_id, parent_id").eq("owner_id", session.userId).eq("planned_date", today),
        session.supabase.from("focus_sessions").select("*").eq("owner_id", session.userId).gte("started_at", startOfLocalDayIso(addDays(today, -1))),
      ])
    : Promise.resolve([[] as Awaited<ReturnType<typeof loadGoals>>, { data: [] as unknown[] }, { data: [] as unknown[] }] as const);
  // Readiness from wearable data (HRV and resting heart rate against your normal, and sleep).
  const wearP = can("wearables") && !past ? session.supabase.from("wearable_daily").select("day, hrv_ms, resting_hr, sleep_minutes").eq("owner_id", subject.user_id).gte("day", addDays(today, -70)).order("day") : Promise.resolve({ data: [] });
  // Your meetings (Outlook calendar). A slow calendar server never holds Today up: after 2.5 s it shows without them.
  const calP: Promise<MeetingsResult> = isSelf && !past
    ? Promise.race([
        loadMeetings(session.supabase, session.userId, tz, today),
        new Promise<MeetingsResult>((r) => setTimeout(() => r({ connected: true, meetings: [], error: "slow" }), 2500)),
      ]).catch((): MeetingsResult => ({ connected: false }))
    : Promise.resolve({ connected: false });

  // Things that don't need the day's data start now, alongside it (each stage is a round trip).
  const sideP = Promise.all([
    isSelf && !past ? loadCoachCheckin(session).catch(() => null) : Promise.resolve(null),
    isSelf && !past ? setupChecklist(session, t).catch(() => []) : Promise.resolve([]),
    isSelf && !past ? loadTidy(session, today).catch(() => null) : Promise.resolve(null),
    isSelf && !past ? loadRoutines(session, today).catch(() => []) : Promise.resolve([] as Routine[]),
    isSelf && !past ? recentCheers(session) : Promise.resolve([] as Awaited<ReturnType<typeof recentCheers>>),
    // Planned tests overdue or within a week (blood work, scans, check-ups).
    !past && can("medical_records")
      ? session.supabase.from("planned_tests").select("*").eq("owner_id", subject.user_id).lte("due_on", addDays(today, 7)).order("due_on").limit(5).then((r) => (r.data ?? []) as PlannedTest[], () => [] as PlannedTest[])
      : Promise.resolve([] as PlannedTest[]),
  ]);
  const water = await waterSettings(session.supabase, subject.user_id);
  const waterAcc = isSelf ? "write" : waterAccess(session, subject.user_id);
  // Your partner's day for the "Us" card: only what they share with you.
  const pid = isSelf && session.partner && !past ? session.partner.user_id : null;
  const canP = (m: string) => Boolean(pid) && session.isModuleEnabled(m) && session.accessTo(m, pid!) !== "none";
  // Today's line and the cards under the banner: your own day only. A failure just leaves them out.
  const motivationP = isSelf && !past && ["fitness", "body_recomp", "food_diary"].some((k) => session.isShown(k))
    ? motivationData(session)
        .then(async (data) => ({ data, line: await todaysLine(session, data, { title: data.facts.title ? t(data.facts.title) : "", sinceLabel: (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" }) }) }))
        .catch(() => null)
    : Promise.resolve(null);
  const partnerPromiseP = pid && !past
    ? session.supabase.from("weekly_promises").select("title, target").eq("owner_id", pid).eq("week_start", mondayOf(today)).maybeSingle().then((r) => (r.data ?? null) as { title: string; target: number } | null)
    : Promise.resolve(null);
  const [day, me, partner, widgetsRes, { data: photoRows }, partnerDays] = await Promise.all([
    loadDays(session.supabase, subject.user_id, {
      tz,
      today: viewDate,
      days: 30,
      enabled: { medicines: can("medicines"), food: can("food_diary"), checkin: can("checkin"), supplements: can("supplements"), water: waterAcc !== "none" },
      waterTarget: water.target,
      supplementTimes: session.profile.supplement_times,
    }),
    activityFor(session, subject.user_id, today),
    isSelf && session.partner && !past ? activityFor(session, session.partner.user_id, today) : Promise.resolve(null),
    session.supabase.from("user_widgets").select("*").eq("user_id", session.userId).order("position"),
    // Meal photos of the day shown, as a strip under the day view.
    can("food_diary")
      ? session.supabase.from("food_entries").select("photo_path, eaten_at, description").eq("owner_id", subject.user_id).not("photo_path", "is", null).gte("eaten_at", startOfLocalDayIso(viewDate)).lt("eaten_at", startOfLocalDayIso(addDays(viewDate, 2))).order("eaten_at").limit(30)
      : Promise.resolve({ data: [] }),
    pid
      ? waterSettings(session.supabase, pid).then((w) =>
          loadDays(session.supabase, pid, {
            tz,
            today,
            days: 7,
            enabled: { medicines: canP("medicines"), food: canP("food_diary"), checkin: canP("checkin"), supplements: canP("supplements"), water: waterAccess(session, pid) !== "none" },
            waterTarget: w.target,
            supplementTimes: null,
          }),
        )
      : Promise.resolve(null),
  ]);
  // Milestones need the day; the meal photos' links need the photo list: both together.
  const dayPhotos = [...new Map(((photoRows ?? []) as { photo_path: string; eaten_at: string; description: string }[]).filter((p) => localDate(p.eaten_at, tz) === viewDate).map((p) => [p.photo_path, p])).values()].slice(0, 8);
  const [fresh, [checkin, setup, tidy, routines, cheers, plannedTests], photoLinks] = await Promise.all([
    isSelf && !past ? checkMilestones(session, day, me.streak, today) : Promise.resolve([] as Awaited<ReturnType<typeof checkMilestones>>),
    sideP,
    dayPhotos.length ? session.supabase.storage.from("food-photos").createSignedUrls(dayPhotos.map((p) => p.photo_path), 3600).then((r) => r.data ?? []) : Promise.resolve([]),
  ]);
  const plates = dayPhotos.map((p) => ({ ...p, url: photoLinks.find((l) => l.path === p.photo_path)?.signedUrl ?? null })).filter((p) => p.url);

  const [motivation, partnerPromise] = await Promise.all([motivationP, partnerPromiseP]);
  const [[yearGoals, yearTasks, yearFocus], { data: wearRows }, cal] = await Promise.all([yearP, wearP, calP]);
  const wear = (wearRows ?? []) as { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[];
  // Only fresh data counts: last night's (today) or the night before's row.
  const ready = wear.at(-1) && wear.at(-1)!.day >= addDays(today, -1) ? readiness(wear, today) : null;
  const meetings = cal.connected ? cal.meetings.filter((m) => !m.allDay) : [];
  const hhmmToMin = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  const busy = busyBlocks(meetings, viewDate);
  const busyMin = busy.reduce((a, b) => a + b.end - b.start, 0);
  const nowMin = hhmmToMin(now);
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
  const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const focusRows = (yearFocus.data ?? []) as FocusSession[];
  const focusToday = focusRows.filter((f) => f.ended_at && localDate(f.started_at, tz) === today);
  // The day timeline and Free time share one window: Day (8 to 20, widened to fit) or 24h, chosen on the timeline.
  const stripMeetings = meetings.map((m) => ({ start: m.startDate < viewDate ? 0 : hhmmToMin(m.start), end: m.endDate > viewDate ? 1440 : hhmmToMin(m.end), title: m.title }));
  const stripFocus = focusToday.map((f) => { const st = hhmmToMin(localTime(f.started_at, tz)); return { start: st, end: st + Math.max(5, Math.round((Date.parse(f.ended_at!) - Date.parse(f.started_at)) / 60000)) }; });
  const range = dayRange(dayRangeMode, [...stripMeetings.flatMap((m) => [m.start, m.end]), ...stripFocus.flatMap((f) => [f.start, f.end]), ...day.events.map((e) => hhmmToMin(e.time))]);
  const free = cal.connected ? freeBlocks(busy, Math.max(range.from, nowMin), range.to) : [];
  const freeMin = free.reduce((a, b) => a + b.end - b.start, 0);
  const bestFree = [...free].sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  const yearOverall = overallProgress(yearGoals);
  const yearNext = nextMilestones(yearGoals, today, 1)[0];
  const yearTaskRows = ((yearTasks.data ?? []) as Pick<Task, "id" | "done_at" | "title" | "planned_start" | "est_minutes" | "goal_id" | "parent_id">[]).filter((r) => !r.parent_id);
  // Today's planned tasks, woven into Next up so the day is one list.
  const goalTitle = new Map(yearGoals.map((g) => [g.goal.id, g.goal.title]));
  const todaysTasks = yearTaskRows.filter((r) => !r.done_at).map((r) => ({ id: r.id, title: r.title, start: r.planned_start ? r.planned_start.slice(0, 5) : null, minutes: r.est_minutes, goal: r.goal_id ? (goalTitle.get(r.goal_id) ?? null) : null }));

  const rs = day.today.rings;
  const score = dayScore(rs);
  const left = rs.filter((r) => r.pct < 1).length;
  const missed = {
    dueDoses: day.dueDoses,
    dueSupplements: day.dueSupplements,
    water: { ml: day.waterMl, target: water.target, start: water.start, end: water.end },
    mealsLogged: can("food_diary") ? day.mealsToday : null,
    checkinDone: can("checkin") ? day.checkinToday : null,
  };
  // Closed today: Today turns to tomorrow (no more "Next up" for today).
  const closedToday = isSelf && !past && Boolean(day.close?.closed_at);
  const dayStatus = day.today;
  const { data: planRows } = closedToday && can("food_diary")
    ? await session.supabase.from("meal_plan").select("id, meal, title, for_user").eq("household_id", session.household.id).eq("plan_date", day.tomorrow.date).not("title", "is", null)
    : { data: [] };
  const tomorrowMeals = ((planRows ?? []) as { id: string; meal: "breakfast" | "lunch" | "dinner" | "snack"; title: string; for_user: string | null }[])
    .filter((m) => !m.for_user || m.for_user === session.userId)
    .sort((a, b) => ["breakfast", "lunch", "snack", "dinner"].indexOf(a.meal) - ["breakfast", "lunch", "snack", "dinner"].indexOf(b.meal));
  // Today's medicines get their own card near the top; Next up then leaves them out.
  const medsCard = isSelf && !past && (day.medsCard.doses.length || day.medsCard.supplements.length) ? buildMedsCard(day.medsCard.doses, day.medsCard.supplements, now) : null;
  const items = !isSelf ? [] : past ? missedOn(missed) : withTasks(nextUp({
        now,
        dueDoses: medsCard ? [] : day.dueDoses,
        dueSupplements: medsCard ? [] : day.dueSupplements,
        water: { ml: day.waterMl, target: water.target, start: water.start, end: water.end },
        mealsLogged: can("food_diary") ? day.mealsToday : null,
        checkinDone: can("checkin") ? day.checkinToday : null,
      }), todaysTasks, now);
  const view = session.profile.home_view ?? "arc";
  const hour = Number(now.slice(0, 2));
  const greeting = t(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

  const saved = (widgetsRes.data ?? []) as UserWidget[];
  const layout: { key: string; size: WidgetSize }[] = (saved.length ? saved.map((w) => ({ key: w.widget_key, size: w.size })) : DEFAULT_WIDGETS.map((key) => ({ key, size: WIDGET_BY_KEY[key].defaultSize }))).filter(
    (w) => w.key !== "core.today",
  );

  // What's already above isn't repeated below: today's doses and supplements are in the medicines card, water
  // has its tile (with +); a widget asked for twice shows once.
  // The body plan, while it's active: on Today every day (yours only, today only).
  const bodyPlan = isSelf && !past && session.isShown("body_recomp") ? await loadPlan(session, session.userId) : null;
  // The weekly check-in: on Today on Sunday and Monday, until it's applied or dismissed for this week.
  // Your body today (readiness, sleep, steps, weight): near the top instead of folded under "More on your day".
  const [bodyToday, dayLog, weekRows] = await Promise.all([
    isSelf && !past ? loadBodyToday(session, session.userId, { plan: bodyPlan }).catch(() => null) : Promise.resolve(null),
    isSelf ? loadDayLog(session, viewDate).catch(() => null) : Promise.resolve(null),
    isSelf && !past ? loadThisWeek(session, today, bodyPlan).catch(() => []) : Promise.resolve([]),
  ]);
  const shownAbove = new Set([
    ...(bodyToday ? ["body_recomp.weight", "wearables.today"] : []),
    ...(medsCard && !closedToday ? ["medicines.today", "supplements.today"] : []),
    ...(isSelf && !past && rs.some((r) => r.key === "water") ? ["core.water"] : []),
  ]);
  const moreLayout = fillRows(layout.filter((w, i) => !shownAbove.has(w.key) && layout.findIndex((x) => x.key === w.key) === i));
  const used = WIDGET_GROUPS.filter((g) => moreLayout.some((w) => groupOf(w.key) === g)).length;

  return (
    <PullToRefresh>
    <div data-wide className="space-y-5">
      <TodaySky
        hour={hour}
        kicker={past ? (isSelf ? t("Your day") : t("{person}'s day", { person: subject.display_name })) : isSelf ? `${greeting}, ${session.me.display_name}` : t("{person}'s day", { person: subject.display_name })}
        weekday={new Date(`${viewDate}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(/\.$/, "")}
        day={String(Number(viewDate.slice(8, 10)))}
        status={rs.length === 0 ? "" : left === 0 ? t("Day closed.") : past ? (left === 1 ? t("1 goal missed.") : t("{n} goals missed.", { n: left })) : left === 1 ? t("1 thing left.") : t("{n} things left.", { n: left })}
        side={cal.connected ? (
          <>
            <b className="tabular-nums">{hm(busyMin)}</b> {t("in meetings")}
            <br />
            <span className="tabular-nums">{hm(freeMin)}</span> {t("free")}
          </>
        ) : null}
        streak={me.streak}
        rest={me.pausedNow ? "none" : restDay(me.dates, today, me.quiet)}
        streakLabel={t("Day streak (one rest day a week is fine)")}
        restLabel={{ available: t("Rest day available this week: one missed day won't break the streak"), used: t("This week's rest day is used: log every day to keep the streak") }}
        score={rs.length ? score : null}
        scoreLabel={past ? t("of the day's goals") : t("of today's goals")}
        closed={rs.length > 0 && left === 0}
        mood={day.moodToday}
        festival={festival}
        festivalLabel={festival === "christmas" ? (viewDate.slice(5) >= "12-28" || viewDate.slice(5) === "01-01" ? t("Happy New Year") : t("Merry Christmas")) : festival === "diwali" ? t("Happy Diwali") : undefined}
        line={motivation ? {
          text: motivation.line.text,
          ...(["gym", "lift", "oneLeft", "lowSleep"].includes(motivation.line.situation) ? { href: "/my-body/workout", cta: t("Open workout") }
            : ["walk", "rest"].includes(motivation.line.situation) ? { href: "/my-body", cta: t("Open plan") }
            : ["done", "protein"].includes(motivation.line.situation) ? { href: "/food", cta: t("Open food") }
            : { href: "/motivation", cta: t("See your progress") }),
          change: t("Change voice"),
        } : null}
        nav={
          <div className="-ml-3 flex items-center gap-0.5 text-[13px] font-medium text-fg/70">
            <Link href={`/?date=${addDays(viewDate, -1)}`} scroll={false} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface/50" aria-label={t("Previous day")}>
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            <DateJump
              date={viewDate}
              today={today}
              max={addDays(today, 60)}
              basePath="/"
              label={past && viewDate === addDays(today, -1) ? t("Yesterday") : new Date(`${viewDate}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
            />
            <Link href={addDays(viewDate, 1) === today ? "/" : `/?date=${addDays(viewDate, 1)}`} scroll={false} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface/50" aria-label={past ? t("Next day") : t("Tomorrow")}>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
            {past ? <Link href="/" className="ml-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-fg">{t("Back to today")}</Link> : null}
          </div>
        }
      />
      {medsCard && !closedToday ? <MedsCard groups={medsCard.groups} suppGroups={medsCard.suppGroups} done={medsCard.done} total={medsCard.total} ownerId={session.userId} date={today} /> : null}
      {/* (The medicines card, when shown, is the one tucked into the sky; the timeline then sits below it.) */}
      {isSelf && (meetings.length || focusToday.length || day.events.length || cal.connected) ? (
        <DayStrip
          meetings={stripMeetings}
          focus={stripFocus}
          events={day.events}
          now={past ? null : nowMin}
          past={past}
          t={t}
          mode={dayRangeMode}
          tuck={!(medsCard && !closedToday)}
        />
      ) : null}
      {motivation ? <TodayMotivation session={session} data={motivation.data} /> : null}
      {/* Your body has its own tab now: one line here opens it. */}
      {bodyToday ? <BodyLine b={bodyToday} t={t} /> : null}
      {/* Everything you logged, in the order it happened (with "When?" for late logs). */}
      {dayLog ? <DayLogCard entries={dayLog} date={viewDate} today={!past} t={t} /> : null}
      {/* Wide screens: your day on the left, what's next and the people on the right. */}
      {/* Phones and tablets: one column ordered by what matters now (contextual nudges → how the day is going → what's next →
          setting up → the year → people). Wide screens: your day on the left, what's next and people on the right. */}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)] xl:items-start">
      <div className="min-w-0 max-xl:contents xl:flex xl:flex-col xl:gap-5">
      {isSelf && !past ? (
        <RingWatch
          date={today}
          done={rs.filter((r) => r.pct >= 1).map((r) => r.key)}
          labels={{ water: t("Water"), food: t("Meals"), meds: t("Meds & supplements"), check: t("Check-in") }}
          perfectWeek={perfectWeek(day.statuses, today)}
        />
      ) : null}
      {isSelf && !past && me.pausedNow ? <QuietBanner until={new Date(`${me.pausedNow.until_date}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} /> : null}
      {isSelf && !past && session.isShown("goals") && reviewTime(today, hour) ? (
        <Link href="/plan/review" className="pressable flex items-center gap-3 rounded-[22px] bg-ink px-4 py-3.5 text-cream">
          <span className="text-[22px]" aria-hidden>🗓️</span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{t("Your week in two minutes")}</span><span className="block text-[12px] opacity-70">{t("See how it went and tick a plan for next week.")}</span></span>
          <ChevronRight className="size-4 opacity-70" aria-hidden />
        </Link>
      ) : null}
      {routinesNow(routines, hour, (r) => r.done).slice(0, 1).map((r) => (
        <section key={r.id} className="flex items-center gap-3 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]" aria-label={r.name}>
          <span className="text-[28px]" aria-hidden>{r.emoji ?? "✨"}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{t("{name} routine", { name: r.name })}</p>
            <p className="text-[12px] text-fg-muted">{isComplete(r.steps, r.done) ? t("Done today ✓") : t("{n} of {m} done", { n: r.done.filter((k) => r.steps.some((s) => s.key === k)).length, m: r.steps.length })}</p>
          </div>
          {!isComplete(r.steps, r.done) ? <RoutineRunner routine={r} ownerId={session.userId} /> : null}
        </section>
      ))}
      {setup.length || tidy ? (
        <div className="space-y-5 order-4">
          {setup.length ? <SetupCard items={setup} /> : null}
          {tidy ? <TidyCard features={tidy.shown} suggestion={tidy.suggestion} /> : null}
        </div>
      ) : null}

      {isSelf && !past && (session.profile as { welcome_done_at?: string | null }).welcome_done_at === null ? (
        <section className="flex flex-wrap items-center gap-3 rounded-[20px] bg-accent-soft p-4 [animation:toast-in_.3s_ease-out] order-1">
          <span className="text-2xl" aria-hidden>👋</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t("Welcome to Daybeat")}</p>
            <p className="text-[13px] text-fg-muted">{session.household.solo && !session.partner ? t("Two quick steps: pick your features, then put the app on your home screen.") : t("Three quick steps: pick your features, share with {name}, put the app on your home screen.", { name: session.partner?.display_name ?? t("your partner") })}</p>
          </div>
          <div className="flex items-center gap-2">
            <form action={finishWelcome}><button className="text-[13px] text-fg-muted hover:text-fg">{t("Not now")}</button></form>
            <Link href="/welcome" className={buttonClass("primary", "sm")}>{t("Start")}</Link>
          </div>
        </section>
      ) : null}

      {showYear ? (
        <div className="order-5"><YearCard
          pct={yearOverall.pct}
          active={yearOverall.active}
          step={yearNext ? { id: yearNext.milestone.id, title: yearNext.milestone.title, goalId: yearNext.goal.id, goalTitle: yearNext.goal.title, color: AREA_BY_KEY[yearNext.goal.area].color, due: dueLabel(yearNext.inDays, yearNext.milestone.due_date, locale), overdue: yearNext.inDays !== null && yearNext.inDays < 0 } : null}
          writable={yearNext ? (yearGoals.find((g) => g.goal.id === yearNext.goal.id)?.canWrite ?? true) : true}
          tasks={{ done: yearTaskRows.filter((r) => r.done_at).length, total: yearTaskRows.length }}
          focusMin={minutesOn((yearFocus.data ?? []) as FocusSession[], today, tz)}
          t={t}
        /></div>
      ) : null}

      {isSelf && !past ? <Celebrate milestones={fresh.map((m) => ({ key: m.key, title: m.title, detail: m.detail }))} closedToday={day.today.closed} date={today} /> : null}

      <section className="space-y-4 order-2">
        {rs.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("Turn on medicines, food or check-ins to see your daily goals here.")}</p>
        ) : view === "bars" ? (
          <DayBars rings={rs} t={t} past={past} />
        ) : (
          <DayBlocks
            items={blocksFor({
              rings: rs,
              past,
              t,
              nextDose: [...day.dueDoses.map((d) => d.time), ...day.dueSupplements.map((x) => x.time ?? "")].filter((x) => x && x >= now).sort()[0] ?? null,
              lateDose: medsCard && medsCard.lateAll.length ? { name: medsCard.lateAll[0].name, time: medsCard.lateAll[0].time, count: medsCard.lateAll.length } : null,
              nextMeal: (["breakfast", "lunch", "dinner"] as const).filter((m) => !day.mealsToday.includes(m)).map((m) => t(m === "breakfast" ? "Breakfast" : m === "lunch" ? "Lunch" : "Dinner").toLowerCase())[0] ?? null,
              focus: showYear ? { minutes: minutesOn(focusRows, today, tz), goal: yearNext?.goal.title ?? null } : null,
              free: cal.connected ? { minutes: freeMin, best: bestFree ? clockOf(bestFree.start) : null } : null,
              waterAction: waterAcc === "write" ? <SipButton date={past ? viewDate : undefined} ownerId={isSelf ? undefined : subject.user_id} /> : undefined,
              dateQuery: past ? `?date=${viewDate}` : "",
              readiness: ready?.score ?? null,
            })}
          />
        )}
        {!isSelf && waterAcc === "write" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-2/60 px-3 py-2">
            <span className="text-[13px] text-fg-muted">{t("Water for {name}", { name: subject.display_name })}</span>
            <WaterButtons ownerId={subject.user_id} date={past ? viewDate : undefined} />
          </div>
        ) : null}
        {!isSelf && waterAcc === "none" ? (
          <p className="text-[12px] text-fg-muted"><SettingsText text={t("{name} hasn't shared water with you, so it isn't shown. They can turn it on in Settings → Sharing → Water intake.", { name: subject.display_name })} /></p>
        ) : null}
        {plates.length ? (
          <Link href={viewDate === today ? "/food" : `/food?date=${viewDate}`} className="block">
            <p className="mb-1.5 text-[12px] text-fg-muted">{past ? t("Plates that day") : t("Plates today")}</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {plates.map((p, i) => (
                <span key={p.photo_path} className="relative shrink-0" style={{ animation: `pop .4s ${(i * 0.06).toFixed(2)}s ease-out both` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url!} alt={p.description} className="size-16 rounded-2xl object-cover shadow-[0_0_0_1px_var(--border)]" loading="lazy" />
                  <span className="absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[11px] font-medium text-white">{localTime(p.eaten_at, tz)}</span>
                </span>
              ))}
            </div>
          </Link>
        ) : null}
        <div className="rounded-[22px] bg-surface p-3.5 shadow-[0_0_0_1px_var(--border)]"><WeekStrip week={day.week} today={today} selected={viewDate} t={t} locale={locale} /></div>
      </section>

      {closedToday ? (
        <section className="space-y-3 rounded-[22px] bg-surface p-4 order-2 shadow-[0_0_0_1px_var(--border)] [animation:toast-in_.3s_ease-out]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-2xl bg-accent text-accent-fg" aria-hidden>✓</span>
              <div>
                <p className="font-semibold">{t("Day closed")}</p>
                <p className="text-[13px] text-fg-muted">
                  {t("at {time}", { time: localTime(day.close!.closed_at!, tz) })} · {t("{n}% of the day's goals", { n: score })}
                  {(day.close?.skipped ?? []).length ? ` · ${t("{n} skipped on purpose", { n: day.close!.skipped.length })}` : ""}
                </p>
              </div>
            </div>
            <ReopenDayButton date={today} />
          </div>
          <DayNote date={today} note={day.close?.note ?? null} canEdit />
        </section>
      ) : null}

      {closedToday ? (
        <section className="space-y-2 order-3">
          <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Tomorrow")}</h2>
          <ul className="divide-y divide-border rounded-[20px] bg-surface px-4 shadow-[0_0_0_1px_var(--border)]">
            {[...day.tomorrow.doses.map((d) => ({ key: `d-${d.name}-${d.time}`, time: d.time, label: d.name, look: d })), ...day.tomorrow.supplements.map((x) => ({ key: `s-${x.name}`, time: x.time ?? "", label: x.name, look: x }))]
              .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"))
              .slice(0, 5)
              .map((x) => (
                <li key={x.key} className="flex items-center gap-3 py-3">
                  <PillIcon shape={x.look.pillShape} color={x.look.pillColor} size={26} />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{x.label}</span>
                  <span className="font-mono text-[13px] text-fg-muted">{x.time || t("any time")}</span>
                </li>
              ))}
            {tomorrowMeals.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <span className="grid size-[26px] place-items-center text-lg" aria-hidden>{MEAL_META[m.meal]?.icon ?? "🍽️"}</span>
                <span className="min-w-0 flex-1 truncate text-[15px]">{m.title}</span>
                <span className="text-[13px] text-fg-muted">{t(MEAL_META[m.meal]?.label ?? "Meal")}</span>
              </li>
            ))}
            {!day.tomorrow.doses.length && !day.tomorrow.supplements.length && !tomorrowMeals.length ? (
              <li className="py-3 text-[14px] text-fg-muted">{t("Nothing scheduled yet. Plan meals in Food → Week plan.")}</li>
            ) : null}
          </ul>
        </section>
      ) : null}


      {past && (isSelf || dayStatus?.note) ? (
        <section className="space-y-1 order-2 rounded-[20px] bg-surface px-3 py-2 shadow-[0_0_0_1px_var(--border)]">
          {dayStatus?.closedAt ? <p className="px-1 text-[12px] text-fg-muted">✓ {t("Closed at {time}", { time: localTime(dayStatus.closedAt, tz) })}</p> : null}
          <DayNote date={viewDate} note={dayStatus?.note ?? null} canEdit={isSelf} />
        </section>
      ) : null}

      {past ? (
        <section className="space-y-2 order-3">
          <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Add or fix that day")}</h2>
          <div className="flex flex-wrap gap-2">
            {[
              { href: `/food?date=${viewDate}`, label: t("Food diary"), on: can("food_diary") },
              { href: `/medicines?date=${viewDate}`, label: t("Medicines"), on: can("medicines") },
              { href: "/supplements", label: t("Supplements"), on: can("supplements") },
              { href: `/checkin?date=${viewDate}`, label: t("Check-in"), on: can("checkin") },
              { href: `/bladder?date=${viewDate}`, label: t("Bladder diary"), on: can("bladder_diary") },
            ]
              .filter((x) => x.on)
              .map((x) => (
                <Link key={x.href} href={x.href} className={cx(buttonClass("secondary", "sm"))}>{x.label}</Link>
              ))}
          </div>
        </section>
      ) : null}

      </div>
      <div className="min-w-0 max-xl:contents xl:flex xl:flex-col xl:gap-5">
      {isSelf && !closedToday ? <div className="order-3"><NextUp items={items} ownerId={session.userId} date={viewDate} past={past} /></div> : null}
      {weekRows.length ? <div className="order-3"><ThisWeekCard rows={weekRows} t={t} /></div> : null}
      {plannedTests.length ? <div className="order-3"><PlannedTestsCard tests={plannedTests} today={today} t={t} ownerId={subject.user_id} canWrite={session.accessTo("medical_records", subject.user_id) === "write"} /></div> : null}
      {checkin ? <div className="order-6"><CoachCheckinCard facts={checkin.facts} t={t} /></div> : null}

      {isSelf && !past && !closedToday && Number(now.slice(0, 2)) >= 18 ? (
        <Link href="/close" className="pressable flex items-center justify-between rounded-[20px] bg-fg px-5 py-4 text-bg order-3">
          <span className="flex items-center gap-2 text-[15px] font-medium"><span aria-hidden className="inline-block [animation:sway_4s_ease-in-out_infinite]">🌙</span>{t("Close your day")}</span>
          <span className="text-[13px] opacity-75">{left ? t("{n} left · 30 seconds", { n: left }) : t("All done · 10 seconds")}</span>
        </Link>
      ) : null}

      {partner && session.partner ? (
        <div className="order-6"><PartnerCard promise={partnerPromise}
          partner={{ id: session.partner.user_id, name: session.partner.display_name, streak: partner.streak, loggedToday: partner.loggedToday }}
          cheers={cheers.map((c) => ({ name: c.name, emoji: c.emoji }))}
          us={
            partnerDays
              ? {
                  me: rs.map((r) => ({ key: r.key, pct: r.pct })),
                  them: partnerDays.today.rings.map((r) => ({ key: r.key, pct: r.pct })),
                  meName: session.me.display_name,
                  joint: jointWeek(day.week, partnerDays.week, today),
                  hint: partnerHint({
                    name: session.partner.display_name,
                    now,
                    waterPct: partnerDays.today.rings.find((r) => r.key === "water")?.pct ?? null,
                    lastWater: partnerDays.events.filter((e) => e.kind === "water").at(-1)?.time ?? null,
                    mealsLogged: canP("food_diary") ? partnerDays.mealsToday.filter((m) => m !== "snack" && m !== "other").length : null,
                    dosesLeftOverdue: partnerDays.dueDoses.filter((d) => d.time < now).length,
                  }),
                }
              : null
          }
        /></div>
      ) : null}

      {!past ? <div className="order-7 empty:hidden"><InstallPrompt compact /></div> : null}
      </div>
      </div>

      {!past ? <section className="space-y-2.5">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("More on your day")}</h2>
          <Link href="/customize" className="text-[13px] text-fg-muted hover:text-fg">{t("Edit")}</Link>
        </div>
        {(() => {
          const groups = WIDGET_GROUPS.map((g) => ({ g, mine: fillRows(moreLayout.filter((w) => groupOf(w.key) === g)) })).filter((x) => x.mine.length);
          const render = ({ g, mine }: (typeof groups)[number]) => (
            <div key={g} className="space-y-2">
              {used > 1 ? <h3 className="flex items-center gap-1.5 px-1 text-[12px] font-medium text-fg-muted"><span aria-hidden className="size-1.5 rounded-full bg-accent" />{t(g)}</h3> : null}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {mine.map((w) => (
                  <Suspense key={w.key} fallback={<WidgetSkeleton size={w.size} />}>
                    <Widget widgetKey={w.key} size={w.size} session={session} />
                  </Suspense>
                ))}
              </div>
            </div>
          );
          // The first group shows; the rest fold behind one button.
          const [head, ...tail] = groups;
          if (!head) return null;
          const restCount = tail.reduce((n, x) => n + x.mine.length, 0);
          return <MoreCards first={render(head)} rest={tail.map(render)} restCount={restCount} />;
        })()}
      </section> : null}
    </div>
    </PullToRefresh>
  );
}


/** A day ahead: its date, simple day-by-day navigation, and what's planned (nothing to log yet). */
function AheadView({ session, date, today, t }: { session: Awaited<ReturnType<typeof getSession>>; date: string; today: string; t: Awaited<ReturnType<typeof getT>> }) {
  const locale = `${session.profile.language ?? "en"}-IN`;
  const subject = session.subject;
  const isSelf = subject.user_id === session.userId;
  const tomorrow = date === addDays(today, 1);
  const label = new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-1 pt-2">
        <p className="text-[13px] font-medium text-fg-muted">{isSelf ? t("Coming up") : t("{person}'s day", { person: subject.display_name })}</p>
        <h1 className="font-display text-[34px] leading-none">{tomorrow ? t("Tomorrow") : label}</h1>
        <div className="-ml-3 flex flex-wrap items-center gap-0.5 pt-1 text-[13px] font-medium text-fg/70">
          <Link href={addDays(date, -1) === today ? "/" : `/?date=${addDays(date, -1)}`} scroll={false} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface/50" aria-label={t("Previous day")}>
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
          <DateJump date={date} today={today} max={addDays(today, 60)} basePath="/" label={tomorrow ? label : t("Pick a day")} />
          {date < addDays(today, 60) ? (
            <Link href={`/?date=${addDays(date, 1)}`} scroll={false} className="pressable grid size-8 place-items-center rounded-full hover:bg-surface/50" aria-label={t("Next day")}>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : null}
          <Link href="/" className="ml-1 rounded-full bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-fg">{t("Back to today")}</Link>
        </div>
      </header>
      <FutureDay session={session} ownerId={subject.user_id} date={date} t={t} />
    </div>
  );
}
