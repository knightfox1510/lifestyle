/** One line about the body side of the week, for the weekly summary (plain and AI). Pure. */
export function bodyWeekLine(o: {
  kgChange: number | null;
  proteinGoal: number | null;
  /** Protein per logged day this week, and whether you trained that day. */
  days: { date: string; protein: number; trained: boolean }[];
  liftDays: number;
  sets: number;
  bestLift: { name: string; change: number } | null;
  readinessAvg: number | null;
}): string | null {
  const parts: string[] = [];
  if (o.kgChange !== null) parts.push(`${o.kgChange > 0 ? "+" : ""}${o.kgChange} kg`);
  const logged = o.days.filter((d) => d.protein > 0);
  if (o.proteinGoal && logged.length) {
    const hit = logged.filter((d) => d.protein >= o.proteinGoal!).length;
    let p = `protein hit ${hit} of ${logged.length} days`;
    const avg = (xs: typeof logged) => (xs.length ? Math.round(xs.reduce((a, d) => a + d.protein, 0) / xs.length) : null);
    const rest = avg(logged.filter((d) => !d.trained)), train = avg(logged.filter((d) => d.trained));
    if (rest !== null && train !== null && train - rest >= 20 && rest < o.proteinGoal) p += ` (short on rest days: ${rest} g vs ${train} g)`;
    parts.push(p);
  }
  if (o.liftDays) parts.push(`${o.liftDays} lifting ${o.liftDays === 1 ? "day" : "days"} (${o.sets} sets)`);
  if (o.bestLift && o.bestLift.change !== 0) parts.push(`${o.bestLift.name} est. ${o.bestLift.change > 0 ? "up" : "down"} ${Math.abs(o.bestLift.change)} kg`);
  if (o.readinessAvg !== null) parts.push(`readiness ${o.readinessAvg} on average`);
  return parts.length ? parts.join(", ") + "." : null;
}
