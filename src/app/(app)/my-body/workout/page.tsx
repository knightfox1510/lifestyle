import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { addDays, shortDate, shortDay, todayIn } from "@/lib/dates";
import { Card, EmptyState, buttonClass } from "@/components/ui";
import { WorkoutScreen } from "@/components/workout/workout-screen";
import { DoToday, QuickDone } from "@/components/workout/quick";
import { loadWorkout } from "@/lib/workout";
import { missedSession } from "@/lib/missed";
import { CARDIO_EXTRA, CARDIO_NOTE, sessionDone } from "@/modules/recomp/done";
import { WorkoutLogCard } from "@/components/workout/today-log";
import { Circuits } from "@/components/workout/circuits";
import { routinesOf } from "@/modules/fitness/circuit";
import { dowOf } from "@/lib/recomp";
import { ChangeDay } from "@/components/workout/change-day";

export const metadata = { title: "Workout" };

/** Today's session (or a past day's, to fill in later): each exercise filled in, one tap to log. */
export default async function WorkoutPage({ searchParams }: PageProps<"/my-body/workout">) {
  const session = await getSession();
  const t = await getT(session);
  const q = await searchParams;
  const today = todayIn(session.profile.timezone);
  const asked = typeof q.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : today;
  const date = asked > today ? today : asked < addDays(today, -60) ? today : asked;
  const who = typeof q.who === "string" ? q.who : null;
  if (!session.isModuleEnabled("fitness")) return <EmptyState title={t("Workouts are turned off")}>{t("Turn on Workouts in Settings → Features.")}</EmptyState>;
  const w = await loadWorkout(session, date, who);
  if (!w) return <EmptyState title={t("No plan yet")}><Link href="/body/plan" className={buttonClass("primary", "md")}>{t("Make my plan")}</Link></EmptyState>;
  const { data, plan } = w;
  const missed = date === today && data.ownerId === data.me ? await missedSession(session, plan, today) : null;
  const gymDay = data.day.kind === "strength" || Object.keys(data.done).length > 0;
  const cardio = data.logs.filter((l) => l.notes === CARDIO_NOTE || l.notes === CARDIO_EXTRA);
  const instead = data.day.kind !== "rest" ? data.logs.find((l) => l.notes === CARDIO_NOTE) : undefined;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h2 className="font-display text-[24px] leading-tight">{t(data.day.title)}</h2>
          <p className="text-[12.5px] text-fg-muted">{date === today ? t("Today") : t("Filling in {day}", { day: `${shortDay(date)} ${shortDate(date)}` })}{data.day.minutes ? ` · ${t("{n} min", { n: data.day.minutes })}` : ""}</p>
        </div>
        <div className="flex gap-2">
          {data.ownerId === data.me && session.accessTo("body_recomp", data.me) === "write" ? (
            <ChangeDay ownerId={data.me} date={date} isToday={date === today} changed={Boolean(plan.day_swaps?.[date]) || plan.day_moves?.[date] !== undefined}
              days={plan.week.filter((d) => d.kind === "strength" && d.dow !== (plan.day_moves?.[date] ?? dowOf(date))).map((d) => ({ dow: d.dow, label: `${shortDay(addDays(date, d.dow - dowOf(date)))} · ${t(d.title)}` }))} />
          ) : null}
          <Link href="/my-body" className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">{t("Close")}</Link>
        </div>
      </div>
      {missed ? <DoToday ownerId={data.me} from={missed.date} label={`${shortDay(missed.date)} · ${t(missed.title)}`} /> : null}
      {instead ? <p className="rounded-[22px] bg-accent-soft px-4 py-3 text-[14px] font-semibold">✓ {t("Done today: {x} instead", { x: instead.title })}</p> : null}
      {gymDay ? (
        <WorkoutScreen key={`${data.ownerId}:${date}:${data.day.title}`} data={data} />
      ) : data.day.kind === "rest" ? (
        <Card><p className="text-sm">{t("Recover: sleep well, a short walk is fine")}</p></Card>
      ) : data.day.cardioOnly && !sessionDone(data.day, { lifted: false, logs: data.logs }) ? (
        <Card><p className="text-sm text-fg-muted">{t("Start a routine below. It counts as this day's workout.")}</p></Card>
      ) : (
        <Card className="space-y-3">
          {sessionDone(data.day, { lifted: false, logs: data.logs }) ? (
            instead ? null : <p className="text-sm font-semibold">{t("Done today")}</p>
          ) : (
            <>
              <p className="text-sm text-fg-muted">{data.day.kind === "walk" ? t("A walk day. One tap when you've walked.") : t("One tap when you're done.")}</p>
              <QuickDone ownerId={data.me} date={date} day={data.day} />
            </>
          )}
        </Card>
      )}
      {data.ownerId === data.me ? (
        <>
          <WorkoutLogCard title={date === today ? t("Logged today") : t("Logged that day")} items={data.logged} addHref={null} />
          <Circuits key={date} ownerId={data.me} date={date} routines={routinesOf(plan.setup.routines)} today={data.day.circuits ?? []} canEdit={session.accessTo("body_recomp", data.me) === "write"} done={cardio} />
          <p className="px-1 text-[13px]"><Link href={`/body/plan/edit?day=${dowOf(date)}`} className="underline">{t("Change this day's exercises")}</Link></p>
        </>
      ) : null}
      <p className="px-1 text-[12px] text-fg-muted">
        {t("Forgot to log?")} {[1, 2, 3].map((n) => addDays(today, -n)).map((d) => <Link key={d} href={`/my-body/workout?date=${d}`} className="mr-2 underline">{shortDay(d)}</Link>)}
      </p>
    </div>
  );
}
