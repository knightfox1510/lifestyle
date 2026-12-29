/** Your own changes to the program: a weekday's exercises and cardio routines, kept when the plan is remade. Pure. */
import { EXERCISE_BY_ID } from "@/modules/fitness/library";
import { isHold } from "@/modules/fitness/workout";
import type { PlanDay, Setup } from "./plan";

export const REP_CHOICES = ["3–5", "5", "6–8", "8–10", "8–12", "10–12", "10–15", "12–15", "15–20", "20–25"];
export const HOLD_CHOICES = ["15–20 s", "20–30 s", "30–45 s", "45–60 s", "60–90 s"];
/** The choices for a move, with whatever it has now among them. */
export function repChoices(name: string, current: string) {
  const list = isHold(name) ? HOLD_CHOICES : REP_CHOICES;
  return list.includes(current) ? list : [current, ...list];
}

export type DayExercise = { id: string; sets: number; reps: string };

/** A weekday with these exercises. A day with exercises is a training day; a training day emptied is a rest day. */
export function editDay(day: PlanDay, list: DayExercise[], setup: Pick<Setup, "where" | "minutes">): PlanDay {
  const exercises = list.flatMap((x) => { const e = EXERCISE_BY_ID.get(x.id); return e ? [{ id: e.id, name: e.name, sets: x.sets, reps: x.reps }] : []; });
  const same = JSON.stringify(exercises.map((x) => [x.id, x.sets, x.reps])) === JSON.stringify((day.exercises ?? []).map((x) => [x.id, x.sets, x.reps]));
  if (same) return day;
  if (!exercises.length) return { dow: day.dow, kind: "rest", title: "Rest", minutes: 0, edited: true, ...(day.circuits ? { circuits: day.circuits } : {}) };
  if (day.kind === "strength") return { ...day, exercises, edited: true };
  return { dow: day.dow, kind: "strength", title: setup.where.includes("gym") ? "Gym session" : "Session at home", minutes: setup.minutes, exercises, edited: true, ...(day.circuits ? { circuits: day.circuits } : {}) };
}

export const hasEdits = (week: PlanDay[]) => week.some((d) => d.edited);

/**
 * A remade week with your changes carried over. Cardio routines stay on their weekday. Edited exercises stay on their
 * weekday if it is still a training day, else move to a new training day of the same kind; a day you emptied stays off.
 */
export function keepEdits(prev: PlanDay[], next: PlanDay[]): PlanDay[] {
  const out = next.map((d) => (prev[d.dow]?.circuits?.length ? { ...d, circuits: prev[d.dow].circuits } : d));
  const taken = new Set<number>();
  const homeless: PlanDay[] = [];
  for (const old of prev.filter((d) => d.edited)) {
    const now = out[old.dow];
    if (old.kind !== "strength") { out[old.dow] = { ...old, ...(now.circuits ? { circuits: now.circuits } : {}) }; continue; }
    if (now.kind === "strength") { out[old.dow] = { ...now, exercises: old.exercises, edited: true }; taken.add(old.dow); }
    else homeless.push(old);
  }
  for (const old of homeless) {
    const to = out.find((d) => d.kind === "strength" && !d.edited && !taken.has(d.dow) && d.session === old.session);
    if (to) { out[to.dow] = { ...to, exercises: old.exercises, edited: true }; taken.add(to.dow); }
  }
  return out;
}
