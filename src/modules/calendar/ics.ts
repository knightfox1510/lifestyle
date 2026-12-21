/**
 * Pure ICS parsing for the work calendar: turns an Outlook/Google published
 * calendar into the meetings that overlap one local day. Handles recurring
 * meetings (RRULE), moved or cancelled single occurrences (RECURRENCE-ID),
 * all-day events, and Outlook's Windows time-zone names (via the file's own
 * VTIMEZONE blocks). No I/O.
 */
import ICAL from "ical.js";
import { addDays, localDate, localTime } from "@/lib/dates";

export type Meeting = {
  /** Local "HH:MM" in the person's time zone; "00:00" for all-day. */
  start: string;
  end: string;
  /** Local dates, so a meeting that crosses midnight is still understood. */
  startDate: string;
  endDate: string;
  allDay: boolean;
  title: string;
  location: string | null;
  online: boolean;
  /** Tentative or declined-by-organiser items are kept but flagged. */
  tentative: boolean;
};

const ONLINE = /teams\.microsoft\.com|zoom\.us|meet\.google\.com|webex\.com|microsoft teams meeting/i;
const MAX_OCCURRENCES = 400;

function zoneOffsetMin(d: Date, tz: string): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - d.getTime()) / 60000;
}

/** UTC instant for a local wall-clock date + minutes-after-midnight. */
export function localInstant(date: string, min: number, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 0, min));
  return new Date(guess.getTime() - zoneOffsetMin(guess, tz) * 60000);
}

export function parseMeetings(ics: string, date: string, tz: string): Meeting[] {
  let root: ICAL.Component;
  try {
    root = new ICAL.Component(ICAL.parse(ics));
  } catch {
    throw new Error("That doesn't look like a calendar file.");
  }
  // Register the file's own time zones (Outlook uses names like "India Standard Time").
  for (const z of root.getAllSubcomponents("vtimezone")) {
    try {
      ICAL.TimezoneService.register(z);
    } catch {
      /* a bad zone only affects events that use it */
    }
  }

  const winStart = localInstant(date, 0, tz);
  const winEnd = localInstant(addDays(date, 1), 0, tz);
  const events = root.getAllSubcomponents("vevent").map((c) => new ICAL.Event(c));
  const masters = new Map<string, ICAL.Event>();
  const singles: ICAL.Event[] = [];
  for (const e of events) {
    if (e.isRecurrenceException()) continue;
    if (e.isRecurring()) masters.set(e.uid, e);
    else singles.push(e);
  }
  const exceptions: ICAL.Event[] = events.filter((e) => e.isRecurrenceException());
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex);

  const out: Meeting[] = [];
  const push = (ev: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const allDay = start.isDate;
    if (allDay) {
      // All-day dates are plain calendar dates, not instants.
      const sd = `${String(start.year).padStart(4, "0")}-${String(start.month).padStart(2, "0")}-${String(start.day).padStart(2, "0")}`;
      const ed = `${String(end.year).padStart(4, "0")}-${String(end.month).padStart(2, "0")}-${String(end.day).padStart(2, "0")}`;
      if (!(sd <= date && date < ed)) return;
      out.push({ start: "00:00", end: "23:59", startDate: sd, endDate: ed, allDay: true, title: ev.summary || "Busy", location: null, online: false, tentative: false });
      return;
    }
    const s = start.toJSDate();
    const e = end.toJSDate();
    if (e <= winStart || s >= winEnd) return;
    const text = `${ev.location ?? ""} ${ev.description ?? ""}`;
    const status = String(ev.component.getFirstPropertyValue("status") ?? "").toUpperCase();
    if (status === "CANCELLED") return;
    const busy = String(ev.component.getFirstPropertyValue("x-microsoft-cdo-busystatus") ?? "").toUpperCase();
    if (busy === "FREE") return; // shown as free time in Outlook, so free here too
    out.push({
      start: localTime(s, tz),
      end: localTime(e, tz),
      startDate: localDate(s, tz),
      endDate: localDate(e, tz),
      allDay: false,
      title: ev.summary || "Busy",
      location: ev.location?.trim() && !ONLINE.test(ev.location) ? ev.location.trim().slice(0, 80) : null,
      online: ONLINE.test(text),
      tentative: status === "TENTATIVE" || busy === "TENTATIVE",
    });
  };

  for (const ev of singles) push(ev, ev.startDate, ev.endDate);
  for (const ev of masters.values()) {
    const it = ev.iterator();
    let n = 0;
    for (let next = it.next(); next && n < MAX_OCCURRENCES; next = it.next(), n++) {
      const det = ev.getOccurrenceDetails(next);
      if (det.startDate.toJSDate() >= winEnd) break;
      push(det.item, det.startDate, det.endDate);
    }
  }
  return out.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}
