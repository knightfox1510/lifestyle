import Link from "next/link";
import { formatDate } from "@/modules/medical/meta";
import { PlannedTestDone } from "@/components/today/planned-test-done";
import { TEST_KIND_META, daysUntil, type PlannedTest } from "@/modules/medical/planned";

type T = (k: string, v?: Record<string, string | number>) => string;

/** Today: planned tests that are overdue or due within a week, so they're seen without opening Health. */
export function PlannedTestsCard({ tests, today, t, ownerId, canWrite }: { tests: PlannedTest[]; today: string; t: T; ownerId: string; canWrite: boolean }) {
  if (!tests.length) return null;
  const when = (x: PlannedTest) => {
    const n = daysUntil(x, today);
    return n < 0 ? t("{n} days overdue", { n: -n }) : n === 0 ? t("today") : n === 1 ? t("tomorrow") : t("in {n} days", { n });
  };
  return (
    <section className="space-y-1 rounded-[20px] bg-surface px-4 py-3 shadow-[0_0_0_1px_var(--border)]" aria-label={t("Planned tests")}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-fg-muted">{t("Planned tests")}</h2>
        <Link href="/medical/labs" className="text-[13px] font-medium text-accent">{t("All")} →</Link>
      </div>
      <ul className="divide-y divide-border">
        {tests.map((x) => {
          const n = daysUntil(x, today);
          return (
            <li key={x.id} className="flex items-center gap-2">
              <Link href="/medical/labs" className="flex min-w-0 flex-1 items-center gap-3 py-2">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-lg">{TEST_KIND_META[x.kind].icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{x.title}</span>
                  <span className="block truncate text-[13px] text-fg-muted">
                    <span className={n < 0 ? "font-semibold text-danger" : n <= 1 ? "font-semibold text-fg" : undefined}>{when(x)}</span>
                    {" · "}
                    {[n > 1 ? formatDate(x.due_on) + (x.due_time ? ` ${x.due_time}` : "") : x.due_time, x.fasting ? (n === 1 ? t("fast after dinner tonight") : t("fasting")) : null, x.place].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Link>
              {canWrite ? <PlannedTestDone id={x.id} ownerId={ownerId} title={x.title} /> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
