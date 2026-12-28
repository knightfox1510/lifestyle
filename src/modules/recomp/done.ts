/** Whether today's planned session has been done, from what's logged. Pure. */
export function sessionDone(
  w: { kind: string; minutes: number } | null,
  o: { lifted: boolean; logs: { kind: string; duration_minutes: number | null }[] },
): boolean {
  if (!w) return false;
  // A walk day is done by walking: most of the planned minutes (in one go or several).
  if (w.kind === "walk") return o.logs.filter((l) => l.kind === "walk" || l.kind === "run").reduce((a, l) => a + (l.duration_minutes ?? 0), 0) >= w.minutes * 0.75;
  // Otherwise walks never count: a strength day needs lifting or a gym workout; an activity day any other workout.
  return o.lifted || o.logs.some((l) => l.kind !== "walk" && (w.kind !== "strength" || l.kind === "gym"));
}
