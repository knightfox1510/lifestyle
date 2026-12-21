import type { Goal, GoalArea, GoalMilestone } from "@/lib/types";

/** The six life areas goals belong to, with the colour token each one uses. */
export const GOAL_AREAS: { key: GoalArea; label: string; emoji: string; color: string; soft: string }[] = [
  { key: "work", label: "Work", emoji: "💼", color: "var(--cat-water)", soft: "color-mix(in oklab, var(--cat-water) 18%, var(--surface))" },
  { key: "health", label: "Health", emoji: "🏃", color: "var(--accent)", soft: "var(--accent-soft)" },
  { key: "money", label: "Money", emoji: "🪙", color: "var(--sun)", soft: "color-mix(in oklab, var(--sun) 22%, var(--surface))" },
  { key: "family", label: "Family", emoji: "🏡", color: "var(--danger)", soft: "var(--danger-soft)" },
  { key: "learning", label: "Learning", emoji: "📚", color: "var(--cat-meds)", soft: "color-mix(in oklab, var(--cat-meds) 18%, var(--surface))" },
  { key: "joy", label: "Joy", emoji: "🎈", color: "var(--cat-food)", soft: "color-mix(in oklab, var(--cat-food) 18%, var(--surface))" },
];
export const AREA_BY_KEY = Object.fromEntries(GOAL_AREAS.map((a) => [a.key, a])) as Record<GoalArea, (typeof GOAL_AREAS)[number]>;

const DAY = 86_400_000;
/** Whole days since 1970 for a YYYY-MM-DD date (time zone free). */
export function dayNum(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}

export type Progress = { done: number; total: number; pct: number };

/** Share of a goal's milestones that are ticked (0 steps = 0%; a done goal is 100%). */
export function goalProgress(goal: Pick<Goal, "status">, milestones: Pick<GoalMilestone, "done_at">[]): Progress {
  const total = milestones.length;
  const done = milestones.filter((m) => m.done_at).length;
  if (goal.status === "done") return { done: total, total, pct: 100 };
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** Average progress over goals, for the climb on the Plan screen (paused goals don't count). */
export function overallProgress(goals: { goal: Goal; milestones: GoalMilestone[] }[]) {
  const live = goals.filter((g) => g.goal.status !== "paused");
  if (!live.length) return { pct: 0, active: 0, done: 0 };
  const pct = Math.round(live.reduce((a, g) => a + goalProgress(g.goal, g.milestones).pct, 0) / live.length);
  return { pct, active: live.filter((g) => g.goal.status === "active").length, done: live.filter((g) => g.goal.status === "done").length };
}

export type Pace = "not-started" | "ahead" | "on-track" | "behind";

/** Compares how far through its time a goal is with how much of it is done. Needs a finish line. */
export function pace(goal: Goal, progress: Progress, today: string): Pace | null {
  if (goal.status !== "active" || !goal.due_date) return null;
  const start = dayNum(goal.start_date);
  const end = dayNum(goal.due_date);
  const now = dayNum(today);
  if (now < start) return "not-started";
  const elapsed = end === start ? 100 : Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  const diff = progress.pct - elapsed;
  return diff > 10 ? "ahead" : diff < -15 ? "behind" : "on-track";
}

/** Where a goal's bar sits on a year's roadmap, as fractions (0..1) of the year. Null if it's outside it. */
export function roadmapBar(goal: Pick<Goal, "start_date" | "due_date">, year: number) {
  const y0 = dayNum(`${year}-01-01`);
  const y1 = dayNum(`${year}-12-31`);
  const span = y1 - y0 + 1;
  const s = dayNum(goal.start_date);
  const e = goal.due_date ? dayNum(goal.due_date) : y1;
  if (e < y0 || s > y1) return null;
  const from = Math.max(s, y0);
  const to = Math.min(e, y1);
  return { left: (from - y0) / span, width: Math.max((to - from + 1) / span, 0.02), openEnd: !goal.due_date, startsBefore: s < y0, endsAfter: Boolean(goal.due_date) && e > y1 };
}

/** Fraction (0..1) of the year for a date, or null if it falls outside that year. */
export function yearFraction(date: string, year: number) {
  const y0 = dayNum(`${year}-01-01`);
  const span = dayNum(`${year}-12-31`) - y0 + 1;
  const n = dayNum(date) - y0;
  return n < 0 || n >= span ? null : n / span;
}

/** Upcoming undone milestones across goals: dated ones first by date, then undated in goal order. */
export function nextMilestones(goals: { goal: Goal; milestones: GoalMilestone[] }[], today: string, limit = 3) {
  const rows = goals
    .filter((g) => g.goal.status === "active")
    .flatMap((g) => {
      const open = g.milestones.filter((m) => !m.done_at).sort((a, b) => a.position - b.position);
      // Only the first open step of a goal is "next"; later ones wait their turn.
      const first = open[0];
      return first ? [{ goal: g.goal, milestone: first, inDays: first.due_date ? dayNum(first.due_date) - dayNum(today) : null }] : [];
    });
  return rows
    .sort((a, b) => (a.inDays ?? 99_999) - (b.inDays ?? 99_999) || a.goal.created_at.localeCompare(b.goal.created_at))
    .slice(0, limit);
}

/** "Fri", "tomorrow", "in 12 days", "3 days ago" for a milestone's date. */
export function dueLabel(inDays: number | null, date: string | null, locale = "en-IN") {
  if (inDays === null || !date) return "";
  if (inDays === 0) return "today";
  if (inDays === 1) return "tomorrow";
  if (inDays === -1) return "yesterday";
  if (inDays < 0) return `${-inDays} days ago`;
  if (inDays <= 6) return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" });
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The climb: points along the trail (in a 362×190 box) a climber walks up as progress grows. */
export const TRAIL = [
  [30, 150],
  [110, 118],
  [190, 92],
  [270, 66],
  [334, 34],
] as const;

/** Position on the trail for a progress percentage (0 = base camp, 100 = summit). */
export function trailPoint(pct: number) {
  const p = Math.min(100, Math.max(0, pct)) / 100;
  const seg = Math.min(TRAIL.length - 2, Math.floor(p * (TRAIL.length - 1)));
  const f = p * (TRAIL.length - 1) - seg;
  const [x0, y0] = TRAIL[seg];
  const [x1, y1] = TRAIL[seg + 1];
  return { x: Math.round(x0 + (x1 - x0) * f), y: Math.round(y0 + (y1 - y0) * f) };
}

/** One step per line (a leading "-", "•" or number is ignored); at most 20. */
export function parseSteps(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 20);
}

