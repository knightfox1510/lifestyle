/**
 * Pure maths for the weekly review and the year in pixels: what happened in a
 * Monday-to-Sunday week, and how a year of moods lays out as a grid. No I/O.
 */
import { dayNum } from "@/modules/goals/logic";
import { focusedMinutes, localDay } from "@/modules/goals/plan";
import type { FocusSession, Goal, GoalMilestone, Task } from "@/lib/types";

const iso = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);

/** The Monday of the week a date falls in. */
export function weekStart(date: string): string {
  const n = dayNum(date);
  const dow = new Date(n * 86400000).getUTCDay(); // 0 = Sunday
  return iso(n - ((dow + 6) % 7));
}
export const addDays = (date: string, days: number) => iso(dayNum(date) + days);
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export const MOODS = [
  { n: 1, label: "Rough", emoji: "😣" },
  { n: 2, label: "Low", emoji: "😕" },
  { n: 3, label: "Okay", emoji: "😐" },
  { n: 4, label: "Good", emoji: "🙂" },
  { n: 5, label: "Great", emoji: "😄" },
] as const;

export type JournalDay = { date: string; mood: number | null; hasText: boolean };
export type ReviewInput = {
  start: string; // Monday
  tz: string;
  goals: { goal: Goal; milestones: GoalMilestone[] }[];
  tasks: Task[];
  sessions: FocusSession[];
  /** One per day that has a journal entry or a check-in mood (journal mood wins). */
  days: JournalDay[];
};

export type Review = {
  start: string;
  end: string;
  stepsDone: number;
  goalsFinished: { id: string; title: string }[];
  tasksDone: number;
  focus: { minutes: number; sessions: number; emberDays: number; perDay: { date: string; minutes: number }[]; bestDay: string | null };
  moods: { average: number | null; logged: number; wrote: number };
  /** Goals that moved this week, most steps first. */
  moved: { id: string; title: string; area: Goal["area"]; steps: number }[];
  /** Steps due in the seven days after this week, soonest first. */
  nextWeek: { id: string; goalTitle: string; title: string; due: string }[];
  /** quiet: nothing happened; steady: something did; strong: a lot did. */
  tone: "quiet" | "steady" | "strong";
};

export function reviewWeek(input: ReviewInput): Review {
  const { start, tz } = input;
  const dates = weekDays(start);
  const end = dates[6];
  const inWeek = (iso: string | null) => (iso ? ((d) => d >= start && d <= end)(localDay(iso, tz)) : false);

  const ms = input.goals.flatMap((g) => g.milestones.map((m) => ({ g: g.goal, m })));
  const stepsDoneList = ms.filter(({ m }) => inWeek(m.done_at));
  const finished = input.goals.filter(({ goal }) => inWeek(goal.completed_at)).map(({ goal }) => ({ id: goal.id, title: goal.title }));
  const tasksDone = input.tasks.filter((t) => inWeek(t.done_at)).length;

  const done = input.sessions.filter((s) => s.ended_at && dates.includes(localDay(s.started_at, tz)));
  const perDay = dates.map((date) => ({
    date,
    minutes: done.filter((s) => localDay(s.started_at, tz) === date).reduce((n, s) => n + focusedMinutes(s), 0),
  }));
  const minutes = perDay.reduce((n, d) => n + d.minutes, 0);
  const best = perDay.reduce<{ date: string; minutes: number } | null>((b, d) => (d.minutes > (b?.minutes ?? 0) ? d : b), null);

  const week = input.days.filter((d) => d.date >= start && d.date <= end);
  const moods = week.map((d) => d.mood).filter((m): m is number => m !== null);

  const byGoal = new Map<string, { id: string; title: string; area: Goal["area"]; steps: number }>();
  for (const { g } of stepsDoneList) {
    const cur = byGoal.get(g.id) ?? { id: g.id, title: g.title, area: g.area, steps: 0 };
    cur.steps += 1;
    byGoal.set(g.id, cur);
  }

  const nextFrom = addDays(end, 1);
  const nextTo = addDays(end, 7);
  const nextWeek = ms
    .filter(({ g, m }) => g.status === "active" && !m.done_at && m.due_date && m.due_date >= nextFrom && m.due_date <= nextTo)
    .map(({ g, m }) => ({ id: m.id, goalTitle: g.title, title: m.title, due: m.due_date! }))
    .sort((a, b) => a.due.localeCompare(b.due));

  const doneSessions = done.filter((s) => s.completed).length;
  const score = stepsDoneList.length * 2 + tasksDone + doneSessions + finished.length * 3;
  return {
    start,
    end,
    stepsDone: stepsDoneList.length,
    goalsFinished: finished,
    tasksDone,
    focus: { minutes, sessions: doneSessions, emberDays: perDay.filter((d) => d.minutes > 0).length, perDay, bestDay: best?.date ?? null },
    moods: {
      average: moods.length ? Math.round((moods.reduce((a, b) => a + b, 0) / moods.length) * 10) / 10 : null,
      logged: moods.length,
      wrote: week.filter((d) => d.hasText).length,
    },
    moved: [...byGoal.values()].sort((a, b) => b.steps - a.steps || a.title.localeCompare(b.title)),
    nextWeek,
    tone: score === 0 ? "quiet" : score >= 8 ? "strong" : "steady",
  };
}

// ----------------------------------------------------------------- pixels

export type Pixel = { date: string; mood: number | null; hasText: boolean; future: boolean };

/** Twelve months of days, each with its mood: the "year in pixels" grid. */
export function yearPixels(year: number, days: JournalDay[], today: string): Pixel[][] {
  const by = new Map(days.map((d) => [d.date, d]));
  return Array.from({ length: 12 }, (_, m) => {
    const len = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    return Array.from({ length: len }, (_, i) => {
      const date = `${year}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      const d = by.get(date);
      return { date, mood: d?.mood ?? null, hasText: d?.hasText ?? false, future: date > today };
    });
  });
}

export function pixelStats(grid: Pixel[][]) {
  const all = grid.flat();
  const moods = all.map((p) => p.mood).filter((m): m is number => m !== null);
  const counts = [1, 2, 3, 4, 5].map((n) => moods.filter((m) => m === n).length);
  // Longest run of consecutive days with a mood or words.
  let best = 0;
  let run = 0;
  for (const p of all) {
    if (p.mood !== null || p.hasText) best = Math.max(best, ++run);
    else run = 0;
  }
  return {
    logged: all.filter((p) => p.mood !== null || p.hasText).length,
    average: moods.length ? Math.round((moods.reduce((a, b) => a + b, 0) / moods.length) * 10) / 10 : null,
    counts,
    longestRun: best,
  };
}

/** Journal entries and check-in moods as one list of days; a mood set in the journal wins over the check-in's. */
export function journalDays(entries: { entry_date: string; body: string; mood: number | null }[], checkins: { checkin_date: string; mood: number | null }[]): JournalDay[] {
  const by = new Map<string, JournalDay>();
  for (const c of checkins) if (c.mood !== null) by.set(c.checkin_date, { date: c.checkin_date, mood: c.mood, hasText: false });
  for (const e of entries) {
    const prev = by.get(e.entry_date);
    by.set(e.entry_date, { date: e.entry_date, mood: e.mood ?? prev?.mood ?? null, hasText: e.body.trim() !== "" });
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}
