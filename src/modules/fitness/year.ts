/** A year of movement, one square per day. Pure: the caller loads workouts, lift days and steps. */
export type MoveDay = { date: string; sessions: number; minutes: number; lifted: boolean; steps: number | null; level: 0 | 1 | 2 | 3 | 4 };

/** Steps that count as a "moving" day on their own. */
export const MOVING_STEPS = 7000;

export function moveLevel(d: Omit<MoveDay, "level">): MoveDay["level"] {
  const work = d.minutes + (d.lifted && !d.minutes ? 45 : 0);
  if (work >= 75) return 4;
  if (work >= 40) return 3;
  if (work > 0 || d.sessions > 0) return 2;
  if ((d.steps ?? 0) >= MOVING_STEPS) return 1;
  return 0;
}

/** Every day of the year up to `today`, Monday-first weeks (columns) of 7 days (rows). */
export function moveYear(o: { year: number; today: string; workouts: { performed_on: string; duration_minutes: number | null }[]; liftDays: Set<string>; steps: Map<string, number> }) {
  const first = `${o.year}-01-01`;
  const last = `${o.year}-12-31` < o.today ? `${o.year}-12-31` : o.today;
  const byDay = new Map<string, { sessions: number; minutes: number }>();
  for (const w of o.workouts) {
    if (w.performed_on < first || w.performed_on > last) continue;
    const x = byDay.get(w.performed_on) ?? { sessions: 0, minutes: 0 };
    x.sessions += 1;
    x.minutes += w.duration_minutes ?? 0;
    byDay.set(w.performed_on, x);
  }
  const days: MoveDay[] = [];
  for (let t = Date.parse(`${first}T12:00:00Z`); ; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (date > last) break;
    const w = byDay.get(date) ?? { sessions: 0, minutes: 0 };
    const lifted = o.liftDays.has(date);
    const base = { date, sessions: w.sessions + (lifted && !w.sessions ? 1 : 0), minutes: w.minutes, lifted, steps: o.steps.get(date) ?? null };
    days.push({ ...base, level: moveLevel(base) });
  }
  const startDow = (new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const sessions = days.reduce((a, d) => a + d.sessions, 0);
  const moving = days.filter((d) => d.level > 0).length;
  // Longest run of moving days.
  let best = 0, run = 0;
  for (const d of days) { run = d.level > 0 ? run + 1 : 0; best = Math.max(best, run); }
  const months = Array.from({ length: 12 }, (_, m) => days.filter((d) => Number(d.date.slice(5, 7)) === m + 1).reduce((a, d) => a + d.sessions, 0));
  return { days, startDow, sessions, moving, longestRun: best, months };
}
