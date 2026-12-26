import type { ArcEvent } from "@/lib/today";
import { dayRange, type DayRangeMode } from "@/modules/day-range";
import { DayRangeToggle } from "./day-range-toggle";

type T = (key: string, vars?: Record<string, string | number>) => string;
const KIND_COLOR: Record<ArcEvent["kind"], string> = { water: "var(--blue)", food: "var(--orange)", meds: "var(--cat-meds)", check: "var(--yellow)" };
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * The day timeline: meetings (from your connected calendar) as blue blocks, what you logged as small marks, focus
 * sessions as dashed lilac blocks, and an ink bar for now. "Day" is 8 to 20, widened to fit anything outside it;
 * "24h" is the whole day. The choice is kept on this device.
 */
export function DayStrip({ meetings, focus, events, now, past, t, mode = "day", tuck = true }: {
  meetings: { start: number; end: number; title: string }[];
  focus: { start: number; end: number }[];
  events: ArcEvent[];
  now: number | null;
  past: boolean;
  t: T;
  mode?: DayRangeMode;
  /** The first card under the sky tucks up into it. */
  tuck?: boolean;
}) {
  const { from: FROM, to: TO, ticks } = dayRange(mode, [
    ...meetings.flatMap((m) => [m.start, m.end]),
    ...focus.flatMap((f) => [f.start, f.end]),
    ...events.map((e) => toMin(e.time)),
  ]);
  const pct = (m: number) => `${(Math.min(TO, Math.max(FROM, m)) - FROM) / (TO - FROM) * 100}%`;
  const title = mode === "full" ? t("The whole day") : t("The day, {from} to {to}", { from: FROM / 60, to: TO / 60 });
  return (
    <section className={`relative z-10 rounded-[22px] bg-surface px-3.5 pb-2 pt-3 shadow-[0_6px_20px_rgba(60,40,20,.10),0_0_0_1px_var(--border)] ${tuck ? "-mt-12" : ""}`} aria-label={title}>
      <div className="mb-2.5 flex items-center justify-between gap-2 text-[12px] font-semibold">
        <span>{title}</span>
        <span className="flex items-center gap-2">
          <span className="font-medium text-fg-muted">{meetings.length ? (meetings.length === 1 ? t("1 meeting") : t("{n} meetings", { n: meetings.length })) : past ? "" : t("No meetings")}</span>
          <DayRangeToggle mode={mode} />
        </span>
      </div>
      <div className="relative h-[30px] rounded-[10px] bg-arc-track">
        {focus.map((f, i) => (
          <span key={`f${i}`} className="absolute inset-y-0 rounded-[8px] border-[1.5px] border-dashed border-lilac-ink/60 bg-lilac/40" style={{ left: pct(f.start), width: `calc(${pct(f.end)} - ${pct(f.start)})` }} />
        ))}
        {meetings.map((m, i) => {
          const wide = m.end - m.start >= 50;
          return (
            <span
              key={`m${i}`}
              title={m.title}
              className="absolute inset-y-0 flex origin-left items-center overflow-hidden rounded-[8px] bg-blue px-1.5 text-[11px] font-semibold text-blue-ink [animation:grow-x_.6s_cubic-bezier(.3,.8,.3,1)_both]"
              style={{ left: pct(m.start), width: `calc(${pct(m.end)} - ${pct(m.start)})`, animationDelay: `${i * 60}ms` }}
            >
              {wide ? <span className="truncate">{m.title}</span> : null}
            </span>
          );
        })}
        {events.map((e, i) => (
          <span key={`e${i}`} className="absolute bottom-1 size-2 -translate-x-1/2 rounded-full ring-2 ring-surface [animation:pop_.4s_ease-out_both]" style={{ left: pct(toMin(e.time)), background: KIND_COLOR[e.kind], animationDelay: `${300 + i * 40}ms` }} />
        ))}
        {now !== null && now >= FROM && now <= TO ? <span aria-hidden className="absolute -bottom-1.5 -top-1.5 w-[3px] -translate-x-1/2 rounded-full bg-fg" style={{ left: pct(now) }} /> : null}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-fg-muted tabular-nums">
        {ticks.map((h) => <span key={h}>{h}</span>)}
      </div>
    </section>
  );
}
