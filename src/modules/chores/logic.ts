/** Chores: what is due, whose turn it is, and a points tally so the load stays fair. Pure and unit-tested. */
import { dayNum } from "@/modules/goals/logic";
import { addDays, weekStart } from "@/modules/goals/review";
import type { Chore, ChoreLog } from "@/lib/types";

export const nextDueAfter = (doneOn: string, everyDays: number) => addDays(doneOn, everyDays);

/** Days until due: negative when overdue, 0 when due today. */
export const dueIn = (c: Pick<Chore, "next_due_on">, today: string) => dayNum(c.next_due_on) - dayNum(today);

export type Bucket = "overdue" | "today" | "week" | "later";
export function bucket(c: Pick<Chore, "next_due_on">, today: string): Bucket {
  const d = dueIn(c, today);
  return d < 0 ? "overdue" : d === 0 ? "today" : d <= 7 ? "week" : "later";
}

/** Most overdue first, then soonest, then by name. */
export function sortChores<T extends Pick<Chore, "next_due_on" | "name">>(chores: T[]): T[] {
  return [...chores].sort((a, b) => a.next_due_on.localeCompare(b.next_due_on) || a.name.localeCompare(b.name));
}

/**
 * Whose turn it is after `doneBy` did it. Only chores that alternate hand the
 * turn on: to the next person in the household after whoever did it.
 */
export function nextAssignee(chore: Pick<Chore, "assign" | "assigned_to">, memberIds: string[], doneBy: string): string | null {
  if (chore.assign !== "alternate" || memberIds.length < 2) return chore.assigned_to;
  const i = memberIds.indexOf(doneBy);
  return memberIds[(i + 1) % memberIds.length] ?? memberIds[0];
}

export type Tally = { userId: string; points: number; count: number };

/** Points and chores done by each person in the Monday-to-Sunday week that contains `today`. */
export function weekTally(log: Pick<ChoreLog, "done_by" | "done_on" | "points">[], memberIds: string[], today: string): Tally[] {
  const start = weekStart(today);
  const end = addDays(start, 6);
  const inWeek = log.filter((l) => l.done_on >= start && l.done_on <= end);
  return memberIds.map((userId) => {
    const mine = inWeek.filter((l) => l.done_by === userId);
    return { userId, points: mine.reduce((n, l) => n + l.points, 0), count: mine.length };
  });
}

/** Who is ahead and by how much; "even" when within a point (or nothing is done yet). */
export function fairness(tally: Tally[]): { state: "none" | "even" | "ahead"; leader?: string; trailer?: string; gap: number } {
  const total = tally.reduce((n, t) => n + t.points, 0);
  if (total === 0 || tally.length < 2) return { state: "none", gap: 0 };
  const sorted = [...tally].sort((a, b) => b.points - a.points);
  const gap = sorted[0].points - sorted[sorted.length - 1].points;
  if (gap <= 1) return { state: "even", gap };
  return { state: "ahead", leader: sorted[0].userId, trailer: sorted[sorted.length - 1].userId, gap };
}

/**
 * After undoing a completion: the chore goes back to the way it was. The last
 * time done is whatever log entry is now latest, and the next due date follows it
 * (or goes back to the day the chore was created, if it was never done).
 */
export function afterUndo(chore: Pick<Chore, "every_days" | "created_at">, remaining: Pick<ChoreLog, "done_on">[]): { last_done_on: string | null; next_due_on: string } {
  const last = remaining.map((l) => l.done_on).sort().at(-1) ?? null;
  return { last_done_on: last, next_due_on: last ? nextDueAfter(last, chore.every_days) : chore.created_at.slice(0, 10) };
}
