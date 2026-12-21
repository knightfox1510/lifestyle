/** The year in review: what a whole calendar year added up to. Pure, no I/O. */
import { focusedMinutes, localDay } from "@/modules/goals/plan";
import { goalProgress } from "@/modules/goals/logic";
import type { FocusSession, Goal, GoalMilestone, LibraryItem, Task } from "@/lib/types";

export type RecapInput = {
  year: number;
  tz: string;
  goals: { goal: Goal; milestones: GoalMilestone[] }[];
  tasks: Pick<Task, "done_at">[];
  sessions: FocusSession[];
  journal: { entry_date: string; mood: number | null; hasText: boolean }[];
  books: Pick<LibraryItem, "title" | "kind" | "finished_on" | "rating">[];
  /** Positive amounts put into jars this year. */
  deposits: { amount: number; entry_date: string }[];
  chores: { you: number; them: number };
};

export type Recap = {
  year: number;
  goals: { total: number; finished: { id: string; title: string }[]; furthest: { id: string; title: string; pct: number } | null };
  stepsDone: number;
  tasksDone: number;
  focus: { minutes: number; sessions: number; days: number; bestDay: { date: string; minutes: number } | null; longestRun: number };
  journal: { days: number; avgMood: number | null; brightest: string | null };
  books: { count: number; titles: string[] };
  saved: number;
  chores: { you: number; them: number };
  /** True when there is nothing to show yet. */
  empty: boolean;
};

const inYear = (iso: string | null, year: number, tz: string) => (iso ? localDay(iso, tz).startsWith(`${year}-`) : false);

/** Longest run of consecutive calendar days (YYYY-MM-DD, any order). */
export function longestRun(dates: string[]): number {
  const days = [...new Set(dates)].map((d) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000)).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((n, i) => {
    run = i > 0 && n === days[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export function recapYear(i: RecapInput): Recap {
  const { year, tz } = i;
  const finished = i.goals.filter(({ goal }) => goal.status === "done" && inYear(goal.completed_at, year, tz)).map(({ goal }) => ({ id: goal.id, title: goal.title }));
  const stepsDone = i.goals.reduce((n, g) => n + g.milestones.filter((m) => inYear(m.done_at, year, tz)).length, 0);
  const live = i.goals.filter(({ goal }) => goal.status !== "paused" && goal.start_date.slice(0, 4) <= String(year));
  const furthest = live
    .map(({ goal, milestones }) => ({ id: goal.id, title: goal.title, pct: goalProgress(goal, milestones).pct }))
    .filter((g) => g.pct > 0)
    .sort((a, b) => b.pct - a.pct || a.title.localeCompare(b.title))[0] ?? null;

  const done = i.sessions.filter((s) => s.ended_at && localDay(s.started_at, tz).startsWith(`${year}-`));
  const perDay = new Map<string, number>();
  for (const s of done) perDay.set(localDay(s.started_at, tz), (perDay.get(localDay(s.started_at, tz)) ?? 0) + focusedMinutes(s));
  const days = [...perDay.entries()].filter(([, m]) => m > 0);
  const bestDay = days.reduce<{ date: string; minutes: number } | null>((b, [date, minutes]) => (minutes > (b?.minutes ?? 0) ? { date, minutes } : b), null);

  const written = i.journal.filter((j) => j.entry_date.startsWith(`${year}-`) && (j.hasText || j.mood !== null));
  const moods = written.filter((j) => j.mood !== null);
  const brightest = moods.length ? [...moods].sort((a, b) => b.mood! - a.mood! || a.entry_date.localeCompare(b.entry_date))[0].entry_date : null;

  const books = i.books.filter((b) => b.finished_on?.startsWith(`${year}-`));
  const saved = Math.round(i.deposits.filter((d) => d.entry_date.startsWith(`${year}-`) && d.amount > 0).reduce((n, d) => n + d.amount, 0) * 100) / 100;

  const recap: Recap = {
    year,
    goals: { total: live.length, finished, furthest },
    stepsDone,
    tasksDone: i.tasks.filter((t) => inYear(t.done_at, year, tz)).length,
    focus: { minutes: days.reduce((n, [, m]) => n + m, 0), sessions: done.filter((s) => s.completed).length, days: days.length, bestDay, longestRun: longestRun(days.map(([d]) => d)) },
    journal: { days: written.length, avgMood: moods.length ? Math.round((moods.reduce((n, j) => n + j.mood!, 0) / moods.length) * 10) / 10 : null, brightest },
    books: { count: books.length, titles: books.slice(0, 5).map((b) => b.title) },
    saved,
    chores: i.chores,
    empty: false,
  };
  recap.empty = recap.goals.total === 0 && !stepsDone && !recap.tasksDone && !recap.focus.minutes && !written.length && !books.length && !saved && !i.chores.you;
  return recap;
}
