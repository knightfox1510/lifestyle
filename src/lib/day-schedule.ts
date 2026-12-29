import "server-only";

import type { AppSession } from "@/lib/session";
import { localTime } from "@/lib/dates";
import { loadMeetings, type MeetingsResult } from "@/lib/calendar/feed";
import { busyBlocks } from "@/modules/calendar/day";
import { daySchedule, type ScheduleItem } from "@/modules/recomp/schedule";
import type { BodyPlan } from "@/lib/recomp";
import type { PlanDay } from "@/modules/recomp/plan";
import { dowOf } from "@/lib/recomp";

const mins = (t: string | undefined | null, fallback: number) => (t && /^\d{2}:\d{2}/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : fallback);

export type DaySchedule = { items: ScheduleItem[]; calendar: "connected" | "error" | "none"; meetings: number };

/**
 * Today's plan of when to eat, walk, train and sleep, around your own meetings (titles never used). Only for your
 * own Body screen: other people's calendars are not read. The calendar is given 2.5 seconds; without it the
 * schedule uses the usual times.
 */
export async function loadDaySchedule(session: AppSession, o: {
  today: string; plan: BodyPlan | null; session: PlanDay | null; doneToday: boolean;
  stepsTarget: number | null; stepsNow: number | null; logged?: { at: number; title: string; vars?: Record<string, string | number>; workout?: boolean }[]; mealsAt: Partial<Record<"breakfast" | "lunch" | "snack" | "dinner", number>>;
}): Promise<DaySchedule> {
  const tz = session.profile.timezone;
  const timeout = new Promise<MeetingsResult>((r) => setTimeout(() => r({ connected: false }), 2500));
  const cal = await Promise.race([loadMeetings(session.supabase, session.userId, tz, o.today).catch(() => ({ connected: false }) as MeetingsResult), timeout]);
  const busy = cal.connected ? busyBlocks(cal.meetings, o.today) : [];
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const meetings = cal.connected
    ? cal.meetings.filter((x) => !x.allDay).map((x) => ({ start: x.startDate < o.today ? 0 : at(x.start), end: x.endDate > o.today ? 1440 : at(x.end) })).filter((x) => x.end > x.start)
    : [];
  const [h, m] = localTime(new Date(), tz).split(":").map(Number);
  const s = o.plan?.setup;
  const w = o.session;
  const gymToday = Boolean(w && w.kind === "strength" && s?.where.includes("gym") && !(s.closedDays ?? []).includes(dowOf(o.today)));
  const items = daySchedule({
    busy,
    meetings,
    now: h * 60 + m,
    wake: mins(s?.wakeAt, 7 * 60),
    bed: mins(s?.bedAt, 23 * 60),
    time: s?.time,
    workout: w && w.kind !== "rest" && w.minutes ? { title: w.title, minutes: w.minutes, gym: gymToday, walk: w.kind === "walk" } : null,
    gymHours: gymToday && s?.gymOpen && s.gymClose ? { open: mins(s.gymOpen, 0), close: mins(s.gymClose, 1440) } : null,
    stepsTarget: o.stepsTarget,
    stepsNow: o.stepsNow,
    eaten: o.mealsAt,
    trained: o.doneToday,
    logged: o.logged,
    walksFrom: s?.walkQuiet?.date === o.today ? s.walkQuiet.until : 0,
  });
  return { items, calendar: cal.connected ? (cal.error ? "error" : "connected") : "none", meetings: meetings.length };
}
