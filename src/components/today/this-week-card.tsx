import Link from "next/link";
import type { WeekRow } from "@/modules/planner/this-week";

type T = (key: string, vars?: Record<string, string | number>) => string;
const ROW = {
  strength: { label: "Strength sessions", unit: "{done} of {target}", href: "/fitness", color: "var(--accent)" },
  protein: { label: "Protein target", unit: "{done} of {target} days", href: "/food", color: "var(--orange)" },
  water: { label: "Water goal", unit: "{done} of {target} days", href: "/food", color: "var(--blue)" },
} as const;

/** The week's targets, filled in from the logs: nothing to tick. */
export function ThisWeekCard({ rows, t }: { rows: WeekRow[]; t: T }) {
  if (!rows.length) return null;
  return (
    <section aria-label={t("This week")} className="rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold">{t("This week")}</h2>
        <span className="text-[12px] text-fg-muted">{t("Counts from your logs")}</span>
      </div>
      <ul className="mt-2 space-y-2.5">
        {rows.map((r) => (
          <li key={r.key}>
            <Link href={ROW[r.key].href} className="block">
              <span className="flex items-baseline justify-between gap-2 text-[13.5px]">
                <span className="font-medium">{t(ROW[r.key].label)}</span>
                <span className="tabular-nums text-fg-muted">{r.done >= r.target ? "✓ " : ""}{t(ROW[r.key].unit, { done: r.done, target: r.target })}</span>
              </span>
              <span className="mt-1 block h-1.5 rounded-full bg-surface-2"><span className="block h-1.5 rounded-full" style={{ width: `${Math.min(100, Math.round((r.done / r.target) * 100))}%`, background: ROW[r.key].color }} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
