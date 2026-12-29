/** Whether today's planned session has been done, from what's logged. Pure. */

import { STEP_WALK } from "@/modules/fitness/log";

/** How a cardio routine is marked in the workout log: done in place of the day's session, or on top of it. */
export const CARDIO_NOTE = "Cardio routine";
export const CARDIO_EXTRA = "Cardio routine, extra";

export type DoneLog = { kind: string; duration_minutes: number | null; notes?: string | null; external_id?: string | null };

export function sessionDone(w: { kind: string; minutes: number } | null, o: { lifted: boolean; logs: DoneLog[] }): boolean {
  if (!w) return false;
  // A cardio routine takes the place of the day's session, unless it was planned on top of a gym session.
  if (w.kind !== "rest" && o.logs.some((l) => l.notes === CARDIO_NOTE)) return true;
  if (w.kind === "walk") {
    const walks = o.logs.filter((l) => l.kind === "walk" || l.kind === "run");
    // A walk you marked yourself is your word that it's done; one the band picked up has to be most of the planned time.
    return walks.some((l) => l.external_id === null && l.notes !== STEP_WALK) || walks.reduce((a, l) => a + (l.duration_minutes ?? 0), 0) >= w.minutes * 0.75;
  }
  // Otherwise walks never count: a strength day needs lifting or a gym workout; an activity day any other workout.
  return o.lifted || o.logs.some((l) => l.kind !== "walk" && l.notes !== CARDIO_EXTRA && (w.kind !== "strength" || l.kind === "gym"));
}
