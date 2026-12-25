/** Planned tests (blood work, scans, check-ups): when they're due, reminders, repeats. Pure; unit-tested. */
export const TEST_KINDS = ["blood", "urine", "scan", "checkup", "dental", "eye", "other"] as const;
export type TestKind = (typeof TEST_KINDS)[number];
export const TEST_KIND_META: Record<TestKind, { label: string; icon: string }> = {
  blood: { label: "Blood test", icon: "🩸" },
  urine: { label: "Urine test", icon: "🧪" },
  scan: { label: "Scan / X-ray", icon: "🩻" },
  checkup: { label: "Check-up", icon: "🩺" },
  dental: { label: "Dental", icon: "🦷" },
  eye: { label: "Eye test", icon: "👁️" },
  other: { label: "Other", icon: "📋" },
};

export type PlannedTest = {
  id: string;
  owner_id: string;
  created_by: string;
  title: string;
  kind: TestKind;
  due_on: string;
  due_time: string | null;
  place: string | null;
  fasting: boolean;
  repeat_months: number | null;
  notes: string | null;
  last_done_on: string | null;
  include_in_ai: boolean;
};

const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

/** Days until it's due (negative = overdue). */
export const daysUntil = (t: Pick<PlannedTest, "due_on">, today: string) => diffDays(today, t.due_on);

/** Same day of the month, `n` months on (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

/** After it's done on `doneOn`: a repeating test's next date (counted from when it was done), else null (finished). */
export function nextAfterDone(t: Pick<PlannedTest, "repeat_months">, doneOn: string): string | null {
  return t.repeat_months ? addMonths(doneOn, t.repeat_months) : null;
}

/**
 * Which reminder is due today: a week before, the day before (with the fasting note), on the day, and once when
 * it's three days overdue. One a day at most; `key` makes each one send once.
 */
export function testReminder(t: PlannedTest, today: string): { key: string; when: "week" | "tomorrow" | "today" | "overdue" } | null {
  const left = daysUntil(t, today);
  const when = left === 7 ? "week" : left === 1 ? "tomorrow" : left === 0 ? "today" : left === -3 ? "overdue" : null;
  return when ? { key: `test:${t.id}:${t.due_on}:${when}`, when } : null;
}

/** Groups for the screen: overdue, in the next 30 days, later. */
export function groupPlanned(tests: PlannedTest[], today: string) {
  const sorted = [...tests].sort((a, b) => a.due_on.localeCompare(b.due_on) || (a.due_time ?? "").localeCompare(b.due_time ?? ""));
  return {
    overdue: sorted.filter((t) => daysUntil(t, today) < 0),
    soon: sorted.filter((t) => daysUntil(t, today) >= 0 && daysUntil(t, today) <= 30),
    later: sorted.filter((t) => daysUntil(t, today) > 30),
  };
}
