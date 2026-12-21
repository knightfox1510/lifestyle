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

export type DaySession = { key: string; title: string; group: SessionGroup; time: string | null; minutes: number | null; state: "done" | "skipped" | "planned" | "missed" };

/**
 * Each day of the week: scheduled classes (done, skipped, still planned, or missed if the day has passed),
 * other workouts you logged, and a strength session for days you logged lifts but no gym workout.
 */
export function weekSessions(o: { week: string[]; today: string; classes: FitnessClass[]; logs: Pick<WorkoutLog, "id" | "performed_on" | "class_id" | "kind" | "title" | "status" | "duration_minutes">[]; liftDays: Set<string> }): DaySession[][] {
  return o.week.map((d) => {
    const out: DaySession[] = [];
    for (const c of classesOn(o.classes, d)) {
      const log = o.logs.find((l) => l.class_id === c.id && l.performed_on === d);
      out.push({ key: `c${c.id}`, title: c.name, group: groupOf(c.kind), time: c.start_time, minutes: c.duration_minutes, state: log ? log.status : d < o.today ? "missed" : "planned" });
    }
    for (const l of o.logs.filter((x) => x.performed_on === d && !x.class_id)) {
      out.push({ key: `l${l.id}`, title: l.title, group: groupOf(l.kind), time: null, minutes: l.duration_minutes, state: l.status });
    }
    if (o.liftDays.has(d) && !out.some((s) => s.group === "strength" && s.state === "done")) {
      out.push({ key: `lift${d}`, title: "Lift", group: "strength", time: null, minutes: null, state: "done" });
    }
    return out;
  });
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
