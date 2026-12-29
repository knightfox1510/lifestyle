import type { LogEntry } from "@/lib/day-log";
import { WhenButton } from "./when-button";

type T = (key: string, vars?: Record<string, string | number>) => string;
const DOT: Record<LogEntry["kind"], string> = { food: "var(--orange)", water: "var(--blue)", dose: "var(--cat-meds)", supplement: "var(--cat-meds)", weight: "var(--accent)", workout: "var(--accent)", lifts: "var(--accent)", sleep: "#5a9ef0", nap: "#5a9ef0" };
const clock = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  return `${h % 12 || 12}${m === "00" ? "" : `:${m}`} ${h < 12 ? "am" : "pm"}`;
};

/**
 * Your day so far, in the order it happened: meals, drinks, doses, supplements, weigh-ins, workouts, sleep and
 * naps. Logged late? "When?" moves an entry to when it really happened. The first eight show; the rest fold.
 */
export function DayLogCard({ entries, date, today, t }: { entries: LogEntry[]; date: string; today: boolean; t: T }) {
  if (!entries.length) return null;
  const row = (x: LogEntry, i: number) => {
    const title = x.kind === "sleep" ? t("Slept {d}", { d: x.detail ?? "" }) : x.kind === "nap" ? t("Nap {d}", { d: x.detail ?? "" }) : x.kind === "water" ? t("Water {ml} ml", { ml: x.detail ?? "" }) : x.kind === "weight" ? t("Weighed {kg} kg", { kg: x.detail ?? "" }) : x.kind === "lifts" ? t("Lifting · {n} sets", { n: x.detail ?? "" }) : x.title;
    const detail = x.kind === "food" || x.kind === "workout" ? x.detail : null;
    const movable = (x.kind === "food" || x.kind === "water" || x.kind === "dose" || x.kind === "weight" || x.kind === "workout") && x.ids.length > 0;
    return (
      <li key={`${x.kind}-${i}`} className="flex flex-wrap items-start gap-x-3 py-1.5">
        <span className="w-14 shrink-0 pt-0.5 text-right text-[12px] tabular-nums text-fg-muted">{x.at ? clock(x.at) : x.kind === "sleep" ? t("Night") : "–"}</span>
        <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[x.kind] }} />
        <span className="min-w-0 flex-1 text-[13.5px]">
          <span className="font-medium">{title}</span>
          {detail ? <span className="text-fg-muted"> · {t(detail)}</span> : null}
        </span>
        {movable ? <WhenButton kind={x.kind as "food" | "water" | "dose" | "weight" | "workout"} ids={x.ids} date={date} at={x.at} today={today} label={title} /> : null}
      </li>
    );
  };
  const first = entries.slice(0, 8);
  const rest = entries.slice(8);
  return (
    <section aria-label={t("Your day so far")} className="rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold">{today ? t("Your day so far") : t("What you did")}</h2>
        <span className="text-[12px] text-fg-muted">{t("Logged late? Tap When?")}</span>
      </div>
      <ol>{first.map(row)}</ol>
      {rest.length ? (
        <details className="group">
          <summary className="cursor-pointer list-none py-1 text-[13px] font-medium text-accent [&::-webkit-details-marker]:hidden">{t("Show {n} more", { n: rest.length })}</summary>
          <ol>{rest.map((x, i) => row(x, i + 8))}</ol>
        </details>
      ) : null}
    </section>
  );
}
