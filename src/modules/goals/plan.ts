/**
 * Pure planner maths for tasks and focus sessions: fitting tasks into the gaps
 * between meetings, and turning finished focus sessions into the numbers the
 * climb and the fire show. No I/O, so it is all unit-tested.
 */
import { freeBlocks, type Block } from "@/modules/calendar/day";
import type { FocusSession, Task } from "@/lib/types";

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const clockLabel = (t: string) => {
  const m = toMin(t);
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

/** Minutes between tasks, so back-to-back work still has a breath. */
export const BREAK = 10;

export type Placement = { taskId: string; start: string; end: string };

/** A task already given a time today occupies that stretch like a meeting. */
export function taskBlocks(tasks: Task[], date: string): Block[] {
  return tasks
    .filter((t) => !t.done_at && t.planned_date === date && t.planned_start)
    .map((t) => {
      const start = toMin(t.planned_start!);
      return { start, end: start + t.est_minutes };
    });
}

/** Merge and sort blocks. */
function merge(blocks: Block[]): Block[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  const out: Block[] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else out.push({ ...b });
  }
  return out;
}

/**
 * Place not-yet-timed tasks into the free gaps: tasks due soonest go first,
 * then the longest, each into the first gap that fits it (plus a short break).
 * `from` is the earliest minute offered, so planning mid-day never lands in
 * the past. Tasks that do not fit are returned in `left`.
 */
export function planDay(opts: {
  tasks: Task[];
  busy: Block[]; // meetings, as minutes
  date: string;
  from?: number;
  to?: number;
}): { placed: Placement[]; left: Task[] } {
  const { tasks, busy, date } = opts;
  const from = Math.max(opts.from ?? 8 * 60, 0);
  const to = opts.to ?? 20 * 60;
  const taken = merge([...busy, ...taskBlocks(tasks, date)]);
  let gaps = freeBlocks(taken, from, to, 5);
  const queue = tasks
    .filter((t) => !t.done_at && !(t.planned_date === date && t.planned_start))
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.est_minutes - a.est_minutes || a.created_at.localeCompare(b.created_at));
  const placed: Placement[] = [];
  const left: Task[] = [];
  for (const t of queue) {
    const i = gaps.findIndex((g) => g.end - g.start >= t.est_minutes);
    if (i < 0) {
      left.push(t);
      continue;
    }
    const g = gaps[i];
    placed.push({ taskId: t.id, start: hhmm(g.start), end: hhmm(g.start + t.est_minutes) });
    const next = g.start + t.est_minutes + BREAK;
    gaps = gaps.flatMap((x, j) => (j !== i ? [x] : next < x.end ? [{ start: next, end: x.end }] : []));
  }
  return { placed, left };
}

/** Today's tasks in clock order, then the untimed ones. */
export function todaysTasks(tasks: Task[], date: string): { timed: Task[]; untimed: Task[] } {
  const mine = tasks.filter((t) => t.planned_date === date);
  const timed = mine.filter((t) => t.planned_start).sort((a, b) => a.planned_start!.localeCompare(b.planned_start!));
  const untimed = mine.filter((t) => !t.planned_start);
  return { timed, untimed };
}

// ---------------------------------------------------------------- focus

export const STOPS = 4; // four finished sessions reach the summit

/** Minutes actually focused: a finished session counts in full, an abandoned one by the time it ran. */
export function focusedMinutes(s: FocusSession): number {
  if (!s.ended_at) return 0;
  const ran = Math.max(0, Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000));
  return s.completed ? s.planned_minutes : Math.min(ran, s.planned_minutes);
}

/** The local YYYY-MM-DD of an instant in a time zone. */
export function localDay(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function minutesOn(sessions: FocusSession[], date: string, tz: string): number {
  return sessions.filter((s) => s.ended_at && localDay(s.started_at, tz) === date).reduce((n, s) => n + focusedMinutes(s), 0);
}

/** Seven days ending today, oldest first: minutes per day, for the row of embers. */
export function weekEmbers(sessions: FocusSession[], today: string, tz: string): { date: string; minutes: number }[] {
  const base = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(base - (6 - i) * 86400000).toISOString().slice(0, 10);
    return { date, minutes: minutesOn(sessions, date, tz) };
  });
}

/** Finished sessions for one goal: how far up its mountain, and how many summits so far. */
export function climbFor(sessions: FocusSession[], goalId: string | null): { stop: number; summits: number } {
  const n = sessions.filter((s) => s.completed && s.goal_id === goalId).length;
  return { stop: n % STOPS, summits: Math.floor(n / STOPS) };
}

/** Seconds left on a running session, from when it started, so a backgrounded tab cannot drift. */
export function secondsLeft(s: Pick<FocusSession, "started_at" | "planned_minutes">, now: number): number {
  return Math.max(0, Math.round((Date.parse(s.started_at) + s.planned_minutes * 60000 - now) / 1000));
}

export const clockMMSS = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

/** 0..1 through the session. */
export function sessionProgress(s: Pick<FocusSession, "started_at" | "planned_minutes">, now: number): number {
  const total = s.planned_minutes * 60000;
  return Math.min(1, Math.max(0, (now - Date.parse(s.started_at)) / total));
}
