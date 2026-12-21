/** A tiny trend line with an end dot (estimated 1RM by week). */
export function Spark({ values, color = "var(--fg)", width = 120, height = 28 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden><circle cx={width - 4} cy={height / 2} r="3" fill={color} /></svg>;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [4 + (i / (values.length - 1)) * (width - 8), height - 4 - ((v - min) / span) * (height - 8)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts.at(-1)!;
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <path d={d} fill="none" stroke={color} strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} style={{ strokeDasharray: 1, animation: "line-draw 1s cubic-bezier(.3,.8,.3,1) both" }} />
      <circle cx={lx} cy={ly} r="3.5" fill={color} className="[animation:pop_.4s_.8s_ease-out_both]" style={{ transformOrigin: `${lx}px ${ly}px` }} />
    </svg>
  );
}
