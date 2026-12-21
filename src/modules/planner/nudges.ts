/** Planner reminders: pure text and timing decisions, so they can be tested. The caller loads the data and sends. */
type T = (key: string, vars?: Record<string, string | number>) => string;
export type Nudge = { title: string; body: string; url: string };

/** Steps due today or already late (days <= 0), soonest first. */
export type DueStep = { title: string; goal: string; days: number };

/**
 * Morning planner nudge. Steps that are due or late win; otherwise, if there are open tasks but
 * nothing is planned for today, offer to plan the day. Nothing to say means no nudge.
 */
export function morningNudge(opts: { steps: DueStep[]; openTasks: number; plannedToday: number }, t: T): Nudge | null {
  const due = [...opts.steps].filter((s) => s.days <= 0).sort((a, b) => a.days - b.days);
  if (due.length) {
    const first = due[0];
    const late = first.days < 0;
    return {
      title: `🏔️ ${due.length === 1 ? (late ? t("A step is late") : t("A step is due today")) : t("{n} steps need you", { n: due.length })}`,
      body: due.length === 1 ? `${first.title} · ${first.goal}` : t("{title} and {n} more", { title: first.title, n: due.length - 1 }),
      url: "/plan",
    };
  }
  if (opts.openTasks > 0 && opts.plannedToday === 0) {
    return {
      title: `🗓️ ${t("Plan your day")}`,
      body: opts.openTasks === 1 ? t("1 task is waiting. Fit it around your meetings in one tap.") : t("{n} tasks are waiting. Fit them around your meetings in one tap.", { n: opts.openTasks }),
      url: "/plan/tasks",
    };
  }
  return null;
}

/** Chores due today or late. Only the person's own turn (or "anyone") counts, so a partner's chore doesn't nag you. */
export function choresNudge(chores: { name: string; days: number; assignedTo: string | null }[], userId: string, t: T): Nudge | null {
  const mine = chores.filter((c) => c.days <= 0 && (!c.assignedTo || c.assignedTo === userId));
  if (!mine.length) return null;
  const late = mine.filter((c) => c.days < 0).length;
  return {
    title: `🧹 ${mine.length === 1 ? t("1 chore is due") : t("{n} chores are due", { n: mine.length })}`,
    body: mine.length === 1 ? mine[0].name : late ? t("{name} and {n} more, {late} late", { name: mine[0].name, n: mine.length - 1, late }) : t("{name} and {n} more", { name: mine[0].name, n: mine.length - 1 }),
    url: "/chores",
  };
}

/** The evening journal prompt: only if nothing is written today. */
export function journalNudge(hasEntryToday: boolean, t: T): Nudge | null {
  if (hasEntryToday) return null;
  return { title: `📓 ${t("How was today?")}`, body: t("Two lines are enough. They go on your year in pixels."), url: "/journal" };
}
