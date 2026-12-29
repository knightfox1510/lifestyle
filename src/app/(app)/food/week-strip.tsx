import Link from "next/link";
import { cx } from "@/components/ui";

export type StripDay = { date: string; weekday: string; day: number; kcal: number; label: string };

/** Seven days at a glance: the ring is green on target, orange over it, plain with nothing logged. */
export function WeekStrip({ days, selected, today, target }: { days: StripDay[]; selected: string; today: string; target: number | null }) {
  return (
    <ol className="flex justify-between gap-1">
      {days.map((d) => {
        const over = Boolean(target && d.kcal > target);
        return (
          <li key={d.date}>
            <Link href={d.date === today ? "/food" : `/food?date=${d.date}`} aria-label={d.label} aria-current={d.date === selected ? "date" : undefined} className="pressable flex flex-col items-center gap-1">
              <span className="text-[11px] text-fg-muted">{d.weekday}</span>
              <span className={cx("grid size-10 place-items-center rounded-full border-[3px] text-[13px] tabular-nums", !d.kcal ? "border-border" : over ? "border-orange" : "border-accent", d.date === selected && "bg-accent-soft font-semibold")}>{d.day}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
