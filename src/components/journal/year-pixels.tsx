import Link from "next/link";
import type { Pixel } from "@/modules/goals/review";
import { MOODS } from "@/modules/goals/review";
import type { T as TFn } from "@/lib/i18n/core";

/** A mood's colour: warm for rough days, green for great ones. All from theme variables, so dark mode just works. */
export const MOOD_COLOR: Record<number, string> = {
  1: "var(--danger)",
  2: "var(--sun)",
  3: "color-mix(in oklab, var(--fg) 28%, var(--surface))",
  4: "color-mix(in oklab, var(--accent) 60%, var(--surface))",
  5: "var(--accent)",
};

/**
 * Your year as a grid: a column per month, a row per day, each day coloured by
 * how it felt. A ring means you wrote something. Past days link to that day's
 * entry; days that haven't happened are faint.
 */
export function YearPixels({ grid, year, selected, t, locale }: { grid: Pixel[][]; year: number; selected: string; t: TFn; locale: string }) {
  const month = (m: number) => new Intl.DateTimeFormat(locale, { month: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(year, m, 1)));
  return (
    <div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: "1.25rem repeat(12, minmax(0, 1fr))" }} role="grid" aria-label={t("Your {year} in pixels", { year })}>
        <span />
        {grid.map((_, m) => (
          <span key={m} className="pb-1 text-center text-[12px] text-fg-muted" aria-hidden>{month(m)}</span>
        ))}
        {Array.from({ length: 31 }, (_, d) => (
          <Row key={d} d={d} grid={grid} selected={selected} year={year} t={t} locale={locale} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-fg-muted" aria-label={t("Colour key")}>
        {MOODS.map((m) => (
          <li key={m.n} className="flex items-center gap-1.5">
            <span className="size-3 rounded-[4px]" style={{ background: MOOD_COLOR[m.n] }} aria-hidden /> {t(m.label)}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] ring-2 ring-inset ring-fg/60" aria-hidden /> {t("Wrote something")}
        </li>
      </ul>
    </div>
  );
}

function Row({ d, grid, selected, year, t, locale }: { d: number; grid: Pixel[][]; selected: string; year: number; t: TFn; locale: string }) {
  return (
    <>
      <span className="pr-1 text-right text-[11px] leading-[1.6rem] text-fg-muted tabular" aria-hidden>{(d + 1) % 5 === 0 || d === 0 ? d + 1 : ""}</span>
      {grid.map((days, m) => {
        const p = days[d];
        if (!p) return <span key={m} aria-hidden />;
        const label = `${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${p.date}T12:00:00Z`))}: ${p.mood ? t(MOODS[p.mood - 1].label) : t("No mood")}${p.hasText ? `, ${t("wrote something")}` : ""}`;
        const style = { background: p.mood ? MOOD_COLOR[p.mood] : "var(--surface-2)", opacity: p.future ? 0.35 : 1 };
        const cls = `block h-[1.6rem] rounded-[5px] ${p.hasText ? "ring-2 ring-inset ring-fg/60" : ""} ${p.date === selected ? "outline outline-2 outline-offset-1 outline-accent" : ""}`;
        return p.future ? (
          <span key={m} className={cls} style={style} aria-hidden />
        ) : (
          <Link key={m} href={`/journal?year=${year}&date=${p.date}`} scroll={false} aria-label={label} title={label} className={`pressable ${cls}`} style={style} />
        );
      })}
    </>
  );
}
