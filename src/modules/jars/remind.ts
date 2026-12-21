/** Jar deposit reminders: pure timing, so it can be tested. The caller loads the jars and sends. */
export type JarRemind = "due" | "chase" | null;

const CHASE_AFTER_DAYS = 3;

/**
 * `day` is the day of the month the person picked (1 to 28). `today` is YYYY-MM-DD.
 * `deposits` are the dates of money put in (entry_date, amount > 0).
 * "due" on the day itself, "chase" three days later, and only while nothing has been put in this month since that day.
 */
export function jarReminder(opts: { day: number | null; today: string; deposits: string[] }): JarRemind {
  if (!opts.day) return null;
  const month = opts.today.slice(0, 7);
  const dom = Number(opts.today.slice(8, 10));
  const start = `${month}-${String(opts.day).padStart(2, "0")}`;
  if (opts.deposits.some((d) => d >= start && d.slice(0, 7) === month)) return null;
  if (dom === opts.day) return "due";
  if (dom === opts.day + CHASE_AFTER_DAYS) return "chase";
  return null;
}
