/**
 * The weekly check-in: how the last 7 days went against the plan, and what (if anything) to change for next week.
 * Weight is judged on averages (a week's weigh-ins against the week before, or the start), never one reading, and
 * only with enough weigh-ins. Changes are small, one at a time, and never below the calorie floor. Pure; unit-tested.
 */
export type CheckinInput = {
  goal: "lose" | "gain" | "recomp";
  paceKg: number;
  startKg: number;
  weekNo: number;
  targets: { kcal: number; protein: number; steps: number; floor: number; maintenance: number };
  plannedSessions: number;
  /** Weigh-ins of the last 14 days, oldest first: { date, kg }. */
  weights: { date: string; kg: number }[];
  /** The last 7 days: calories and protein on days with food logged, steps where the band synced. */
  food: { date: string; kcal: number; protein: number }[];
  steps: number[];
  sessionsDone: number;
  /** "today is different" days this week (eating out, unwell…), which explain a slower week. */
  differentDays: number;
  today: string;
};

export type Change = { kcal?: number; steps?: number };
export type Checkin = {
  status: "on_track" | "too_fast" | "too_slow" | "gaining" | "not_enough_data";
  headline: string;
  weekChangeKg: number | null;
  ateAvg: number | null; daysLogged: number;
  proteinAvg: number | null; proteinShortDays: number;
  stepsAvg: number | null; sessionsDone: number; plannedSessions: number;
  notes: string[];
  /** The one change proposed for next week (from → to), if any. */
  change: Change | null;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r50 = (n: number) => Math.round(n / 50) * 50;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function weekCheckin(i: CheckinInput): Checkin {
  const notes: string[] = [];
  const thisWeek = i.weights.filter((w) => daysBetween(w.date, i.today) < 7).map((w) => w.kg);
  const lastWeek = i.weights.filter((w) => daysBetween(w.date, i.today) >= 7).map((w) => w.kg);
  const before = avg(lastWeek) ?? (i.weekNo <= 1 ? i.startKg : null);
  const now = avg(thisWeek);
  const weekChangeKg = now !== null && before !== null && thisWeek.length >= 2 ? r1(now - before) : null;

  const ateAvg = avg(i.food.map((f) => f.kcal));
  const proteinAvg = avg(i.food.map((f) => f.protein));
  const proteinShortDays = i.food.filter((f) => f.protein < i.targets.protein * 0.85).length;
  const stepsAvg = avg(i.steps.filter((s) => s > 300));
  const logged = i.food.length;
  const ateOnPlan = ateAvg !== null && logged >= 4 && ateAvg <= i.targets.kcal + 100;

  if (proteinShortDays >= 3) notes.push(`Protein was short on ${proteinShortDays} days (about ${Math.round(proteinAvg ?? 0)} g). Add curd, eggs, paneer or a shake to breakfast.`);
  if (logged < 4) notes.push(`Food was logged on ${logged} of 7 days. Log at least 5 next week so the check-in can tell what's working.`);
  else if (ateAvg !== null && ateAvg > i.targets.kcal + 150) notes.push(`You ate about ${Math.round(ateAvg)} kcal a day, ${Math.round(ateAvg - i.targets.kcal)} over the plan. Sticking closer to ${i.targets.kcal} is the first fix.`);
  if (i.plannedSessions && i.sessionsDone < i.plannedSessions - 1) notes.push(`${i.sessionsDone} of ${i.plannedSessions} workouts done. If the week is too full, plan one day fewer.`);
  if (stepsAvg !== null && stepsAvg < i.targets.steps * 0.8) notes.push(`Steps averaged ${Math.round(stepsAvg).toLocaleString()}. Next week's target stays where it is until you reach it.`);
  if (i.differentDays >= 2) notes.push(`${i.differentDays} different days this week (eating out, travel, unwell); a slower week is expected.`);

  const base = { weekChangeKg, ateAvg: ateAvg === null ? null : Math.round(ateAvg), daysLogged: logged, proteinAvg: proteinAvg === null ? null : Math.round(proteinAvg), proteinShortDays, stepsAvg: stepsAvg === null ? null : Math.round(stepsAvg), sessionsDone: i.sessionsDone, plannedSessions: i.plannedSessions, notes };

  if (weekChangeKg === null) {
    return { ...base, status: "not_enough_data", headline: "Weigh in 2 or 3 times next week (same time, before breakfast) to see the trend.", change: null };
  }
  const want = i.goal === "gain" ? i.paceKg : -i.paceKg;
  const lost = -weekChangeKg;
  if (i.goal !== "gain") {
    // Losing much faster than planned (and over 1% a week): eat a little more, to keep muscle and energy.
    if (lost > Math.max(i.paceKg * 1.6, 0.4) && lost > i.startKg * 0.01) {
      return { ...base, status: "too_fast", headline: `−${lost} kg this week: faster than planned.`, change: { kcal: i.targets.kcal + 150 } };
    }
    if (weekChangeKg > 0.3 && i.differentDays < 2) {
      notes.push("A rise like this is often water (salty food, a hard workout, hormones). One week isn't a trend.");
      return { ...base, status: "gaining", headline: `+${weekChangeKg} kg this week.`, change: null };
    }
    if (lost < i.paceKg * 0.4 && i.differentDays < 2) {
      // Slow, but only change the plan when it was followed; otherwise, follow it first.
      if (!ateOnPlan) return { ...base, status: "too_slow", headline: lost > 0 ? `−${lost} kg this week: slower than planned.` : "Weight held steady this week.", change: null };
      // Steps first (easier to live with), then 100 kcal less, never below the floor.
      if (stepsAvg !== null && stepsAvg >= i.targets.steps * 0.9 && i.targets.steps < 12000) return { ...base, status: "too_slow", headline: lost > 0 ? `−${lost} kg this week: slower than planned.` : "Weight held steady this week.", change: { steps: Math.min(12000, i.targets.steps + 1000) } };
      const kcal = Math.max(i.targets.floor, r50(i.targets.kcal - 100));
      return { ...base, status: "too_slow", headline: lost > 0 ? `−${lost} kg this week: slower than planned.` : "Weight held steady this week.", change: kcal < i.targets.kcal ? { kcal } : null };
    }
    // Between 40% and 75% of the pace: a little slow, but one week isn't enough to change the plan.
    if (lost < i.paceKg * 0.75) return { ...base, status: "on_track", headline: `−${lost} kg this week: a little slower than planned, still heading the right way.`, change: null };
    return { ...base, status: "on_track", headline: `−${lost} kg this week. Right on pace.`, change: null };
  }
  // Gaining muscle: about the planned rate; a little more food if nothing moves, a little less if it's too fast.
  if (weekChangeKg > want * 2 && weekChangeKg > 0.4) return { ...base, status: "too_fast", headline: `+${weekChangeKg} kg this week: faster than planned.`, change: { kcal: r50(i.targets.kcal - 150) } };
  if (weekChangeKg < want * 0.3 && ateOnPlan) return { ...base, status: "too_slow", headline: `${weekChangeKg >= 0 ? "+" : ""}${weekChangeKg} kg this week: slower than planned.`, change: { kcal: r50(i.targets.kcal + 150) } };
  return { ...base, status: "on_track", headline: `${weekChangeKg >= 0 ? "+" : ""}${weekChangeKg} kg this week. On pace.`, change: null };
}
