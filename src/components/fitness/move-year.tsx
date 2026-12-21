import type { MoveDay } from "@/modules/fitness/year";

const FILL = ["var(--surface-2)", "color-mix(in oklab, var(--green) 30%, var(--surface-2))", "color-mix(in oklab, var(--green) 55%, var(--surface-2))", "color-mix(in oklab, var(--green) 80%, var(--surface-2))", "var(--orange)"];

/** The year as squares: columns are weeks (Monday on top), deeper green for more work, orange for big days. */
export function MoveGrid({ days, startDow, today, monthLabels, label }: { days: MoveDay[]; startDow: number; today: string; monthLabels: string[]; label: (d: MoveDay) => string }) {
  const cells: (MoveDay | null)[] = [...Array.from({ length: startDow }, () => null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const size = 11, gap = 2.5;
  const W = weeks * (size + gap), H = 7 * (size + gap) + 14;
  // Month labels sit above the week a month starts in.
  const starts = monthLabels.map((m, i) => {
    const idx = days.findIndex((d) => Number(d.date.slice(5, 7)) === i + 1);
    return idx < 0 ? null : { m, x: Math.floor((idx + startDow) / 7) * (size + gap) };
  }).filter(Boolean) as { m: string; x: number }[];
  return (
    // dir="rtl" on the scroller opens it at the latest weeks; the grid itself reads left to right.
    <div dir="rtl" className="overflow-x-auto pb-1 [scrollbar-width:thin]">
      <div dir="ltr" className="inline-block">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={monthLabels.join(" ")} className="block">
        {starts.map((s) => <text key={s.m} x={s.x} y="9" fontSize="9" fill="var(--fg-muted)">{s.m}</text>)}
        {cells.map((d, i) => {
          if (!d) return null;
          const x = Math.floor(i / 7) * (size + gap), y = 14 + (i % 7) * (size + gap);
          return (
            <rect key={d.date} x={x} y={y} width={size} height={size} rx="3" fill={FILL[d.level]} stroke={d.date === today ? "var(--fg)" : "none"} strokeWidth="1.5" className="[animation:pop_.3s_ease-out_both]" style={{ animationDelay: `${Math.min(900, Math.floor(i / 7) * 14)}ms`, transformOrigin: `${x + size / 2}px ${y + size / 2}px` }}>
              <title>{label(d)}</title>
            </rect>
          );
        })}
      </svg>
      </div>
    </div>
  );
}

export const MOVE_FILL = FILL;
