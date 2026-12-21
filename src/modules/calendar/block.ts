import { dayLoad, insights, type DayContext } from "@/modules/calendar/day";
import type { Meeting } from "@/modules/calendar/ics";

export type CalendarBlock = {
  /** True when the link failed and the list may be stale or empty. */
  error: boolean;
  count: number;
  busyMin: number;
  level: "free" | "light" | "busy" | "packed";
  /** Meeting in progress, if any. */
  inProgress: boolean;
  minutesToNext: number | null;
  events: { title: string; start: string; end: string; allDay: boolean; online: boolean; tentative: boolean }[];
  free: { start: string; end: string }[];
  /** Plain-language notes that never contain a meeting title. */
  tips: string[];
};

/** What a phone widget needs from the work calendar. In "private" mode titles become "Meeting". */
export function buildCalendarBlock(meetings: Meeting[], error: boolean, ctx: DayContext, privacy: "private" | "full"): CalendarBlock {
  const load = dayLoad(meetings, ctx.date, ctx.nowTime);
  const timed = meetings.filter((m) => m.endDate > ctx.date || m.allDay || m.end > ctx.nowTime || m.startDate > ctx.date);
  return {
    error,
    count: meetings.length,
    busyMin: load.busyMin,
    level: load.level,
    inProgress: load.now !== null,
    minutesToNext: load.minutesToNext,
    events: [...timed.filter((m) => !m.allDay), ...timed.filter((m) => m.allDay)].slice(0, 8).map((m) => ({
      title: privacy === "full" ? m.title : "Meeting",
      start: m.start,
      end: m.end,
      allDay: m.allDay,
      online: m.online,
      tentative: m.tentative,
    })),
    free: load.free.slice(0, 4),
    tips: insights(meetings, ctx).map((i) => i.text),
  };
}
