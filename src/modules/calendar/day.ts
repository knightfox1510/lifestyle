/**
 * Reads a day's meetings against the rest of Daybeat (doses, meals, water,
 * workouts) and says what the day actually looks like. Pure: callers pass in
 * what they know. Insight text never contains a meeting title, so it is safe
 * on a lock screen even when titles are hidden.
 */
import type { Meeting } from "@/modules/calendar/ics";

export type Block = { start: number; end: number };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const clock = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

/** Timed meetings as clipped minute blocks for one local day, merged where they overlap or touch. */
export function busyBlocks(meetings: Meeting[], date: string): Block[] {
  const raw = meetings
    .filter((m) => !m.allDay)
    .map((m) => ({
      start: m.startDate < date ? 0 : toMin(m.start),
      end: m.endDate > date ? 1440 : toMin(m.end),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);
  const merged: Block[] = [];
  for (const b of raw) {
    const last = merged.at(-1);
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else merged.push({ ...b });
  }
  return merged;
}

/** Gaps between meetings inside the waking day. */
export function freeBlocks(busy: Block[], from = 8 * 60, to = 20 * 60, min = 30): Block[] {
  const out: Block[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.start > cursor && Math.min(b.start, to) - cursor >= min) out.push({ start: cursor, end: Math.min(b.start, to) });
    cursor = Math.max(cursor, b.end);
  }
  if (to - cursor >= min) out.push({ start: cursor, end: to });
  return out;
}

export type DayLoad = {
  count: number;
  allDay: string[];
  busyMin: number;
  /** First meeting that hasn't ended yet. */
  next: Meeting | null;
  /** The meeting in progress right now, if any. */
  now: Meeting | null;
  minutesToNext: number | null;
  free: { start: string; end: string }[];
  /** Longest run of meetings with under 10 minutes between them. */
  longestRunMin: number;
  level: "free" | "light" | "busy" | "packed";
};

export function dayLoad(meetings: Meeting[], date: string, nowTime: string): DayLoad {
  const timed = meetings.filter((m) => !m.allDay && m.endDate >= date);
  const busy = busyBlocks(meetings, date);
  const busyMin = busy.reduce((a, b) => a + (b.end - b.start), 0);
  const now = toMin(nowTime);
  const mins = (m: Meeting) => ({ s: m.startDate < date ? 0 : toMin(m.start), e: m.endDate > date ? 1440 : toMin(m.end) });
  const current = timed.find((m) => mins(m).s <= now && now < mins(m).e) ?? null;
  const upcoming = timed.find((m) => mins(m).s > now) ?? null;
  const next = current ?? upcoming;
  // Back-to-back: merge with a 10 minute tolerance.
  let longest = 0;
  let run: Block | null = null;
  for (const m of timed.map(mins).sort((a, b) => a.s - b.s)) {
    if (run && m.s - run.end < 10) run.end = Math.max(run.end, m.e);
    else {
      if (run) longest = Math.max(longest, run.end - run.start);
      run = { start: m.s, end: m.e };
    }
  }
  if (run) longest = Math.max(longest, (run as Block).end - (run as Block).start);
  return {
    count: meetings.length,
    allDay: meetings.filter((m) => m.allDay).map((m) => m.title),
    busyMin,
    next,
    now: current,
    minutesToNext: upcoming ? mins(upcoming).s - now : null,
    free: freeBlocks(busy).map((b) => ({ start: hhmm(b.start), end: hhmm(b.end) })),
    longestRunMin: longest,
    level: busyMin === 0 ? "free" : busyMin < 120 ? "light" : busyMin < 300 ? "busy" : "packed",
  };
}

export type Insight = { kind: "dose" | "meal" | "water" | "workout" | "load"; text: string };

export type DayContext = {
  date: string;
  nowTime: string;
  dueDoses: { time: string }[];
  mealsLogged: string[];
  waterBehind: boolean;
  /** Today's scheduled classes, "HH:MM". */
  workouts: { name: string; time: string }[];
};

/** Plain-language observations that only make sense once the calendar and the rest of the day meet. */
export function insights(meetings: Meeting[], ctx: DayContext): Insight[] {
  const busy = busyBlocks(meetings, ctx.date);
  if (!busy.length) return [];
  const now = toMin(ctx.nowTime);
  const out: Insight[] = [];
  const load = dayLoad(meetings, ctx.date, ctx.nowTime);

  // 1. Doses that land inside a meeting: take it before, don't forget it.
  for (const d of ctx.dueDoses) {
    const t = toMin(d.time);
    const hit = busy.find((b) => b.start < t && t < b.end);
    if (hit && hit.start > now) out.push({ kind: "dose", text: `Your ${clock(t)} dose falls inside a meeting. Take it before ${clock(hit.start)}.` });
    else if (hit && hit.start <= now && now < hit.end) out.push({ kind: "dose", text: `Your ${clock(t)} dose is due and you're in a meeting until ${clock(hit.end)}.` });
  }

  // 2. Lunch: a solid wall across midday with nothing logged.
  const lunchLogged = ctx.mealsLogged.includes("lunch");
  const midday = freeBlocks(busy, 12 * 60, 15 * 60, 30);
  if (!lunchLogged && now < 15 * 60 && midday.length === 0) {
    out.push({ kind: "meal", text: "No lunch gap between 12 and 3 pm. Eat before your first midday meeting or plan something quick." });
  } else if (!lunchLogged && now < 14 * 60 && midday.length) {
    out.push({ kind: "meal", text: `Lunch window: ${clock(midday[0].start)} to ${clock(midday[0].end)}.` });
  }

  // 3. Long meeting runs: water and a stretch go first to be forgotten.
  if (load.longestRunMin >= 150 && ctx.waterBehind) out.push({ kind: "water", text: `${dur(load.longestRunMin)} of back-to-back meetings and water is behind. Fill a bottle before the next one.` });

  // 4. Workout fit.
  for (const w of ctx.workouts) {
    const t = toMin(w.time);
    const end = t + 60;
    const clash = busy.find((b) => b.start < end && t < b.end);
    if (clash && clash.end > now) {
      const alt = freeBlocks(busy, Math.max(now, 6 * 60), 21 * 60, 45).find((b) => b.start >= now);
      out.push({ kind: "workout", text: alt ? `${w.name} at ${clock(t)} clashes with a meeting. Free ${clock(alt.start)} to ${clock(alt.end)} instead.` : `${w.name} at ${clock(t)} clashes with a meeting and there's no other free hour today.` });
    }
  }

  // 5. The overall shape of the day.
  if (load.level === "packed") out.push({ kind: "load", text: `Heavy day: ${dur(load.busyMin)} in meetings.` });
  return out.slice(0, 4);
}
