/** The training week and the sessions grid. Pure: the caller loads classes, logs, lifts and meetings. */
import type { FitnessClass, WorkoutKind, WorkoutLog } from "@/lib/types";
import { classesOn } from "@/modules/fitness/meta";

export const SESSION_GROUPS = ["strength", "cardio", "mobility", "sport"] as const;
export type SessionGroup = (typeof SESSION_GROUPS)[number];
export const GROUP_LABEL: Record<SessionGroup, string> = { strength: "Strength", cardio: "Cardio", mobility: "Pilates & mobility", sport: "Sport & other" };
export const GROUP_TONE: Record<SessionGroup, "green" | "blue" | "lilac" | "orange"> = { strength: "green", cardio: "blue", mobility: "lilac", sport: "orange" };

export function groupOf(kind: WorkoutKind): SessionGroup {
  if (kind === "gym") return "strength";
  if (kind === "run" || kind === "swim" || kind === "cycle" || kind === "walk" || kind === "dance") return "cardio";
  if (kind === "yoga" || kind === "pilates" || kind === "physio") return "mobility";
  return "sport";
}

export type DaySession = { key: string; title: string; group: SessionGroup; time: string | null; minutes: number | null; state: "done" | "skipped" | "planned" | "missed"; /** The same workout logged more than once that day. */ count?: number; /** From the body plan. */ plan?: boolean; /** A walk: it counts toward steps, not as a training session. */ walk?: boolean };

/** A session the body plan has on a date (strength or an activity; walks are the step target, not a session). */
export type PlanSession = { date: string; title: string; minutes: number; group: SessionGroup };

/**
 * Each day of the week: scheduled classes (done, skipped, still planned, or missed if the day has passed),
 * other workouts you logged, and a strength session for days you logged lifts but no gym workout.
 */
export function weekSessions(o: { week: string[]; today: string; classes: FitnessClass[]; logs: Pick<WorkoutLog, "id" | "performed_on" | "class_id" | "kind" | "title" | "status" | "duration_minutes">[]; liftDays: Set<string>; plan?: PlanSession[] }): DaySession[][] {
  return o.week.map((d) => {
    const out: DaySession[] = [];
    for (const c of classesOn(o.classes, d)) {
      const log = o.logs.find((l) => l.class_id === c.id && l.performed_on === d);
      out.push({ key: `c${c.id}`, title: c.name, group: groupOf(c.kind), time: c.start_time, minutes: c.duration_minutes, state: log ? log.status : d < o.today ? "missed" : "planned" });
    }
    for (const l of o.logs.filter((x) => x.performed_on === d && !x.class_id)) {
      // The same workout logged again that day (five 20-minute walks) is one entry, "× 5".
      const same = out.find((s) => s.key.startsWith("l") && s.title === l.title && s.minutes === l.duration_minutes && s.state === l.status && s.group === groupOf(l.kind));
      if (same) same.count = (same.count ?? 1) + 1;
      else out.push({ key: `l${l.id}`, title: l.title, group: groupOf(l.kind), time: null, minutes: l.duration_minutes, state: l.status, walk: l.kind === "walk" || undefined });
    }
    if (o.liftDays.has(d) && !out.some((s) => s.group === "strength" && s.state === "done")) {
      out.push({ key: `lift${d}`, title: "Lift", group: "strength", time: null, minutes: null, state: "done" });
    }
    // The body plan's session, unless something of the same kind was done (or is booked) that day. A class or
    // activity of any kind counts as the plan's activity (yoga class on a badminton day is still that day's activity).
    for (const p of (o.plan ?? []).filter((x) => x.date === d)) {
      const live = out.filter((s) => s.state !== "skipped" && s.state !== "missed" && !s.walk);
      if (live.some((s) => s.group === p.group) || (p.group !== "strength" && live.some((s) => s.group !== "strength"))) continue;
      out.push({ key: `plan${d}`, title: p.title, group: p.group, time: null, minutes: p.minutes, state: d < o.today ? "missed" : "planned", plan: true });
    }
    return out;
  });
}

/**
 * The week's tally: training sessions (strength, classes, sport and other workouts; walks are the step target, not
 * training) done out of planned, and walks on their own.
 */
export function weekTally(days: DaySession[][]): { done: number; planned: number; walks: number; walkMinutes: number; skipped: number } {
  const all = days.flat();
  const training = all.filter((s) => !s.walk);
  const n = (s: DaySession) => s.count ?? 1;
  return {
    done: training.filter((s) => s.state === "done").reduce((a, s) => a + n(s), 0),
    planned: training.filter((s) => s.state !== "skipped").reduce((a, s) => a + n(s), 0),
    walks: all.filter((s) => s.walk && s.state === "done").reduce((a, s) => a + n(s), 0),
    walkMinutes: all.filter((s) => s.walk && s.state === "done").reduce((a, s) => a + n(s) * (s.minutes ?? 0), 0),
    skipped: training.filter((s) => s.state === "skipped").reduce((a, s) => a + n(s), 0),
  };
}

/** Sessions done per group, per week (weeks start on the given Mondays). Lift days count as strength unless a gym workout was logged that day. */
export function sessionGrid(o: { weeks: string[]; logs: Pick<WorkoutLog, "performed_on" | "kind" | "status">[]; liftDays: Set<string> }): Record<SessionGroup, number[]> {
  const grid = Object.fromEntries(SESSION_GROUPS.map((g) => [g, o.weeks.map(() => 0)])) as Record<SessionGroup, number[]>;
  const end = (w: string) => new Date(Date.parse(`${w}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  const idx = (d: string) => o.weeks.findIndex((w) => d >= w && d <= end(w));
  const gymDays = new Set<string>();
  for (const l of o.logs) {
    if (l.status !== "done") continue;
    const i = idx(l.performed_on);
    if (i < 0) continue;
    grid[groupOf(l.kind)][i] += 1;
    if (l.kind === "gym") gymDays.add(l.performed_on);
  }
  for (const d of o.liftDays) {
    const i = idx(d);
    if (i >= 0 && !gymDays.has(d)) grid.strength[i] += 1;
  }
  return grid;
}
