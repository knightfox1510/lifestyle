import { Badge } from "@/components/ui";
import { formatDate } from "@/modules/medical/meta";
import { TEST_KIND_META, daysUntil, groupPlanned, type PlannedTest } from "@/modules/medical/planned";
import { PlanTestButton, PlannedTestActions } from "./planned-tests";
import { FamilyAlert } from "@/components/family-alert/family-alert";
import type { WatchPerson, WatchRow } from "@/modules/family-watch";

type T = (k: string, v?: Record<string, string | number>) => string;

/** Upcoming tests: overdue first, then the next 30 days, then later; each with its date, place, fasting and repeat. */
export function PlannedSection({ tests, ownerId, today, canWrite, userId, t, fam }: { tests: PlannedTest[]; ownerId: string; today: string; canWrite: boolean; userId: string; t: T; fam?: { people: WatchPerson[]; watches: WatchRow[] } }) {
  const g = groupPlanned(tests, today);
  const when = (x: PlannedTest) => {
    const n = daysUntil(x, today);
    return n < 0 ? t("{n} days overdue", { n: -n }) : n === 0 ? t("today") : n === 1 ? t("tomorrow") : t("in {n} days", { n });
  };
  const row = (x: PlannedTest) => (
    <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <span className="min-w-0">
        <span className="font-medium">{TEST_KIND_META[x.kind].icon} {x.title}</span>
        <span className="block text-xs text-fg-muted">
          {[formatDate(x.due_on) + (x.due_time ? ` ${x.due_time}` : ""), x.place, x.fasting ? t("fasting") : null, x.repeat_months ? (x.repeat_months === 12 ? t("every year") : t("every {n} months", { n: x.repeat_months })) : null].filter(Boolean).join(" · ")}
        </span>
        {x.notes ? <span className="block truncate text-xs text-fg-muted">{x.notes}</span> : null}
        {fam && daysUntil(x, today) >= 0 ? <span className="mt-1 block"><FamilyAlert kind="test" itemId={x.id} itemName={x.title} people={fam.people} watches={fam.watches} /></span> : null}
      </span>
      <span className="flex items-center gap-2">
        <Badge tone={daysUntil(x, today) < 0 ? "danger" : daysUntil(x, today) <= 7 ? "warn" : "neutral"}>{when(x)}</Badge>
        {canWrite ? <PlannedTestActions test={x} ownerId={ownerId} today={today} canDelete={x.owner_id === userId || x.created_by === userId} /> : null}
      </span>
    </li>
  );
  return (
    <section className="space-y-2 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]" aria-label={t("Planned tests")}>
      <h2 className="font-semibold">📅 {t("Planned tests")}</h2>
      {tests.length ? (
        <ul className="divide-y divide-border text-sm">{[...g.overdue, ...g.soon, ...g.later].map(row)}</ul>
      ) : (
        <p className="text-sm text-fg-muted">{t("Blood tests, scans and check-ups you've booked or need to book, with reminders a week before, the day before (with a fasting note) and on the day.")}</p>
      )}
      {canWrite ? <PlanTestButton ownerId={ownerId} today={today} /> : null}
    </section>
  );
}
