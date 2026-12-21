/** Repeating tasks: when the next copy falls. Pure, so it can be tested. */
import { dayNum } from "@/modules/goals/logic";

export const REPEATS = [
  { key: "daily", label: "Every day" },
  { key: "weekdays", label: "Weekdays" },
  { key: "weekly", label: "Every week" },
  { key: "monthly", label: "Every month" },
] as const;
export type Repeat = (typeof REPEATS)[number]["key"];
export const isRepeat = (v: unknown): v is Repeat => REPEATS.some((r) => r.key === v);

const iso = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
const dow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday

/** One step on from a date: tomorrow, the next weekday, a week on, or the same day next month (clamped to month end). */
export function stepOnce(repeat: Repeat, date: string): string {
  const n = dayNum(date);
  if (repeat === "daily") return iso(n + 1);
  if (repeat === "weekly") return iso(n + 7);
  if (repeat === "weekdays") {
    const next = iso(n + 1);
    const d = dow(next);
    return d === 6 ? iso(n + 3) : d === 0 ? iso(n + 2) : next;
  }
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m, Math.min(d, last)) / 86_400_000);
}

/**
 * The due date of the next copy. It follows the old due date (so "every Friday"
 * stays on Fridays even if ticked on Saturday) and always lands after today.
 */
export function nextDue(repeat: Repeat, due: string | null, today: string): string {
  let next = stepOnce(repeat, due ?? today);
  for (let i = 0; i < 400 && next <= today; i++) next = stepOnce(repeat, next);
  return next;
}

export const repeatLabel = (r: string | null) => REPEATS.find((x) => x.key === r)?.label ?? null;
