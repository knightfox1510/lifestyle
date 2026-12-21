import { describe, expect, it } from "vitest";
import { parseMeetings, localInstant } from "@/modules/calendar/ics";
import { busyBlocks, dayLoad, freeBlocks, insights } from "@/modules/calendar/day";
import { normalizeFeedUrl } from "@/modules/calendar/url";
import { buildCalendarBlock } from "@/modules/calendar/block";
import type { Meeting } from "@/modules/calendar/ics";

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//EN
BEGIN:VTIMEZONE
TZID:India Standard Time
BEGIN:STANDARD
DTSTART:16010101T000000
TZOFFSETFROM:+0530
TZOFFSETTO:+0530
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:a
DTSTART;TZID=India Standard Time:20261221T100000
DTEND;TZID=India Standard Time:20261221T110000
RRULE:FREQ=DAILY;COUNT=5
SUMMARY:Standup
LOCATION:Microsoft Teams Meeting
END:VEVENT
BEGIN:VEVENT
UID:a
RECURRENCE-ID;TZID=India Standard Time:20261222T100000
DTSTART;TZID=India Standard Time:20261222T150000
DTEND;TZID=India Standard Time:20261222T153000
SUMMARY:Standup moved
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART;VALUE=DATE:20261221
DTEND;VALUE=DATE:20261222
SUMMARY:Holiday
END:VEVENT
BEGIN:VEVENT
UID:c
DTSTART:20261221T040000Z
DTEND:20261221T050000Z
SUMMARY:Cancelled thing
STATUS:CANCELLED
END:VEVENT
BEGIN:VEVENT
UID:d
DTSTART:20261221T060000Z
DTEND:20261221T070000Z
SUMMARY:Focus block
X-MICROSOFT-CDO-BUSYSTATUS:FREE
END:VEVENT
BEGIN:VEVENT
UID:e
DTSTART:20261221T080000Z
DTEND:20261221T090000Z
SUMMARY:Review (UTC)
LOCATION:Room 4
END:VEVENT
END:VCALENDAR`;

const m = (start: string, end: string, title = "x", extra: Partial<Meeting> = {}): Meeting => ({
  start, end, startDate: "2026-12-21", endDate: "2026-12-21", allDay: false, title, location: null, online: false, tentative: false, ...extra,
});

describe("ics parsing", () => {
  const day = parseMeetings(ICS, "2026-12-21", "Asia/Kolkata");
  it("expands a recurring meeting in Outlook's Windows time zone", () => {
    const s = day.find((x) => x.title === "Standup")!;
    expect([s.start, s.end, s.online]).toEqual(["10:00", "11:00", true]);
  });
  it("converts UTC to the person's zone", () => {
    expect(day.find((x) => x.title === "Review (UTC)")).toMatchObject({ start: "13:30", end: "14:30", location: "Room 4" });
  });
  it("keeps all-day events and drops cancelled or free ones", () => {
    expect(day.find((x) => x.title === "Holiday")?.allDay).toBe(true);
    expect(day.some((x) => x.title === "Cancelled thing" || x.title === "Focus block")).toBe(false);
  });
  it("applies a moved occurrence only to its own day", () => {
    const d2 = parseMeetings(ICS, "2026-12-22", "Asia/Kolkata");
    expect(d2.map((x) => x.title)).toEqual(["Standup moved"]);
    expect(d2[0].start).toBe("15:00");
  });
  it("stops after the recurrence ends", () => {
    expect(parseMeetings(ICS, "2026-12-27", "Asia/Kolkata")).toEqual([]);
  });
  it("rejects text that isn't a calendar", () => {
    expect(() => parseMeetings("hello", "2026-12-21", "UTC")).toThrow();
  });
  it("builds local midnight correctly", () => {
    expect(localInstant("2026-12-21", 0, "Asia/Kolkata").toISOString()).toBe("2026-12-20T18:30:00.000Z");
  });
});

describe("feed url", () => {
  it("accepts Outlook links and webcal", () => {
    expect(normalizeFeedUrl("https://outlook.office365.com/owa/calendar/x@y.com/abc/calendar.ics")).toContain("outlook.office365.com");
    expect(normalizeFeedUrl("webcal://outlook.live.com/owa/calendar/a/b/calendar.ics")).toMatch(/^https:/);
  });
  it("refuses everything that could aim the server somewhere else", () => {
    for (const bad of ["http://outlook.office365.com/a.ics", "https://evil.example/a.ics", "https://outlook.office365.com.evil.example/a.ics", "https://169.254.169.254/latest", "https://localhost/a.ics", "https://user:pw@outlook.office365.com/a.ics", "https://outlook.office365.com:8443/a.ics", "https://outlook.office365.com/owa/calendar/x/calendar.html", "file:///etc/passwd", ""]) {
      expect(normalizeFeedUrl(bad), bad).toBeNull();
    }
  });
});

describe("day shape", () => {
  const meetings = [m("09:00", "10:00"), m("10:00", "11:30"), m("13:00", "14:00"), m("14:05", "17:00")];
  it("merges touching meetings and finds free gaps", () => {
    expect(busyBlocks(meetings, "2026-12-21")).toEqual([{ start: 540, end: 690 }, { start: 780, end: 840 }, { start: 845, end: 1020 }]);
    expect(freeBlocks(busyBlocks(meetings, "2026-12-21")).map((b) => [b.start, b.end])).toEqual([[480, 540], [690, 780], [1020, 1200]]);
  });
  it("reports load, next meeting and back-to-back runs", () => {
    const l = dayLoad(meetings, "2026-12-21", "08:30");
    expect(l.busyMin).toBe(385);
    expect(l.level).toBe("packed");
    expect(l.minutesToNext).toBe(30);
    expect(l.longestRunMin).toBe(240);
    expect(dayLoad(meetings, "2026-12-21", "09:30").now?.start).toBe("09:00");
  });
  it("is quiet on a free day", () => {
    expect(dayLoad([], "2026-12-21", "09:00").level).toBe("free");
    expect(insights([], { date: "2026-12-21", nowTime: "09:00", dueDoses: [], mealsLogged: [], waterBehind: false, workouts: [] })).toEqual([]);
  });
});

describe("insights", () => {
  const ctx = { date: "2026-12-21", nowTime: "09:00", dueDoses: [] as { time: string }[], mealsLogged: [] as string[], waterBehind: false, workouts: [] as { name: string; time: string }[] };
  it("warns when a dose falls inside a meeting, without naming it", () => {
    const t = insights([m("12:30", "14:00", "Board review")], { ...ctx, dueDoses: [{ time: "13:00" }] });
    expect(t[0]).toMatchObject({ kind: "dose" });
    expect(t[0].text).toContain("before 12:30 pm");
    expect(JSON.stringify(t)).not.toContain("Board");
  });
  it("notices a missing lunch gap, and a lunch window when there is one", () => {
    expect(insights([m("11:30", "15:00")], ctx).some((i) => i.kind === "meal" && /No lunch gap/.test(i.text))).toBe(true);
    expect(insights([m("10:00", "11:30"), m("14:00", "15:00")], ctx).some((i) => i.kind === "meal" && /Lunch window/.test(i.text))).toBe(true);
    expect(insights([m("11:30", "15:00")], { ...ctx, mealsLogged: ["lunch"] }).some((i) => i.kind === "meal")).toBe(false);
  });
  it("suggests another slot when a workout clashes", () => {
    const t = insights([m("17:30", "18:30")], { ...ctx, workouts: [{ name: "Yoga", time: "18:00" }] });
    expect(t.find((i) => i.kind === "workout")?.text).toMatch(/Yoga at 6 pm clashes/);
  });
  it("flags long runs with low water, and packed days", () => {
    const t = insights([m("09:00", "12:00"), m("12:05", "14:30")], { ...ctx, waterBehind: true });
    expect(t.some((i) => i.kind === "water")).toBe(true);
    expect(t.some((i) => i.kind === "load")).toBe(true);
  });
});

describe("widget block", () => {
  const ctx = { date: "2026-12-21", nowTime: "09:00", dueDoses: [], mealsLogged: [], waterBehind: false, workouts: [] };
  it("hides titles unless the phone shows full details", () => {
    const meetings = [m("10:00", "11:00", "Layoffs planning", { online: true })];
    expect(buildCalendarBlock(meetings, false, ctx, "private").events[0].title).toBe("Meeting");
    expect(buildCalendarBlock(meetings, false, ctx, "full").events[0].title).toBe("Layoffs planning");
    expect(JSON.stringify(buildCalendarBlock(meetings, false, ctx, "private"))).not.toContain("Layoffs");
  });
  it("drops meetings that already ended, keeps all-day ones", () => {
    const b = buildCalendarBlock([m("07:00", "08:00"), m("10:00", "11:00"), m("00:00", "23:59", "Holiday", { allDay: true })], false, ctx, "full");
    expect(b.events.map((e) => e.title)).toEqual(["x", "Holiday"]);
    expect(b.count).toBe(3);
  });
});
