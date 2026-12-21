/** One plain line about the planner side of the week, for the weekly summary. Pure. */
export type WeekCounts = {
  steps: number;
  tasks: number;
  focusMin: number;
  journalDays: number;
  choresYou: number;
  choresThem: number;
  partner: string | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function plannerWeekLine(c: WeekCounts): string | null {
  const parts: string[] = [];
  if (c.steps) parts.push(`${plural(c.steps, "goal step", "goal steps")} ticked`);
  if (c.tasks) parts.push(`${plural(c.tasks, "task", "tasks")} done`);
  if (c.focusMin) parts.push(`${c.focusMin >= 60 ? `${Math.floor(c.focusMin / 60)}h ${c.focusMin % 60}m` : `${c.focusMin} min`} focused`);
  if (c.journalDays) parts.push(`${plural(c.journalDays, "day", "days")} journalled`);
  const chores = c.choresYou || c.choresThem ? `Chores: you ${c.choresYou} pts${c.partner ? `, ${c.partner} ${c.choresThem} pts` : ""}.` : "";
  if (!parts.length && !chores) return null;
  return [parts.length ? `Planner: ${parts.join(", ")}.` : "", chores].filter(Boolean).join(" ");
}
