/** A 30-day line with your normal range shaded behind it, and the latest point marked. */
export function BandChart({ values, band, color, height = 64, label }: { values: (number | null)[]; band: { low: number; high: number } | null; color: string; height?: number; label: string }) {
  const W = 300, H = height, pad = 6;
  const vals = values.filter((x): x is number => x !== null);
  if (vals.length < 2) return null;
  const lo = Math.min(...vals, band?.low ?? Infinity), hi = Math.max(...vals, band?.high ?? -Infinity);
  const span = hi - lo || 1;
  const y = (v: number) => H - pad - ((v - lo) / span) * (H - pad * 2);
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - pad * 2);
  let d = "";
  values.forEach((v, i) => { if (v !== null) d += `${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)} `; });
  const lastI = values.map((v, i) => (v !== null ? i : -1)).filter((i) => i >= 0).at(-1)!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {band ? <rect x={0} y={y(band.high)} width={W} height={Math.max(2, y(band.low) - y(band.high))} rx="6" fill={color} opacity=".14" /> : null}
      <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} style={{ strokeDasharray: 1, animation: "line-draw 1.1s cubic-bezier(.3,.8,.3,1) both" }} />
      <circle cx={x(lastI)} cy={y(values[lastI]!)} r="4" fill={color} stroke="var(--surface)" strokeWidth="2" className="[animation:pop_.4s_1s_ease-out_both]" style={{ transformOrigin: `${x(lastI)}px ${y(values[lastI]!)}px` }} />
    </svg>
  );
}
