import { TRAIL, trailPoint } from "@/modules/goals/logic";

/**
 * The climb: a trail up a mountain with a camp every quarter of the way and a
 * flag on the summit. The climber stands at `pct` of the way up and glides
 * there when it changes. Pure SVG, so it works on the server and in the
 * browser, and uses the theme's colour variables (so dark mode just works).
 */
export function GoalMountain({ pct, label, className }: { pct: number; label: string; className?: string }) {
  const p = trailPoint(pct);
  return (
    <svg viewBox="0 0 362 190" role="img" aria-label={label} className={className ?? "block w-full"}>
      <circle cx="248" cy="34" r="26" fill="var(--sun)" opacity=".18" />
      <circle cx="248" cy="34" r="14" fill="var(--sun)" />
      <path d="M0 190 L30 150 L110 118 L190 92 L270 66 L334 34 L362 70 V190Z" fill="color-mix(in oklab, var(--accent) 14%, var(--surface))" />
      <path d="M0 190 L60 160 L110 150 L190 128 L270 110 L362 100 V190Z" fill="color-mix(in oklab, var(--accent) 28%, var(--surface))" />
      <path d={`M${TRAIL.map((t) => t.join(" ")).join(" L")}`} fill="none" stroke="var(--accent)" strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" />
      {[1, 2, 3].map((i) => {
        const [x, y] = TRAIL[i];
        const reached = pct >= i * 25;
        return (
          <g key={i} transform={`translate(${x} ${y})`} opacity={reached ? 1 : 0.35}>
            <path d="M-9 0 L0 -14 L9 0Z" fill="var(--sun)" stroke="var(--fg)" strokeWidth="1.5" />
          </g>
        );
      })}
      <path d="M334 34 v-30" stroke="var(--fg)" strokeWidth="2.5" />
      <path d="M334 4 l16 5 l-16 6z" fill="var(--sun)" stroke="var(--fg)" strokeWidth="1.5" />
      <g style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: "transform .8s cubic-bezier(.4,1.3,.5,1)" }}>
        <circle cx="0" cy="-22" r="5" fill="var(--danger)" />
        <rect x="-5" y="-17" width="10" height="13" rx="4" fill="var(--cat-water)" />
        <rect x="-8" y="-16" width="4" height="9" rx="2" fill="var(--accent)" />
        <path d="M-3 -4 v5 M3 -4 v5" stroke="var(--fg)" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}
