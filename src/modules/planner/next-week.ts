/** The weekly review's "plan next week": a few tick-box targets from how this week went. Pure. */

export type WeekStats = { /** A body plan already sets training and protein. */ planned?: boolean; liftDays: number | null; workouts: number | null; proteinDays: number | null; waterDays: number | null; closedDays: number | null; weightChange: number | null };

/**
 * Suggestions for next week: a bit more where this week was light, "keep it up" where it went well.
 * Only for the things you track (null = not tracked). At most five.
 */
export function nextWeekPlan(s: WeekStats): string[] {
  const out: string[] = [];
  if (s.liftDays !== null && !s.planned) out.push(s.liftDays >= 3 ? `Lift ${s.liftDays} times again` : "Lift 3 times");
  if (s.workouts !== null && !s.planned && (s.liftDays === null || s.workouts < 2)) out.push("Two walks or cardio sessions");
  if (s.proteinDays !== null && !s.planned) out.push(s.proteinDays >= 5 ? "Hit protein every day" : "Hit protein on 5 days");
  if (s.waterDays !== null && s.waterDays < 6) out.push("Water goal on 6 days");
  if (s.closedDays !== null) out.push(s.closedDays >= 5 ? "Close every day" : "Close 5 days");
  if (s.weightChange !== null) out.push("Weigh in 3 mornings");
  return out.slice(0, 5);
}
