import { jarFillY } from "@/modules/jars/logic";

/** A jar that fills from the base. The level glides when the amount changes. Theme colours only, so dark mode just works. */
export function JarSvg({ uid, pct, label, color = "var(--sun)", className }: { uid: string; pct: number; label: string; color?: string; className?: string }) {
  const y = jarFillY(pct);
  const id = `jar-${uid.replace(/\W/g, "")}`;
  const body = "M22 30 H98 V128 Q98 142 84 142 H36 Q22 142 22 128Z";
  return (
    <svg viewBox="0 0 120 150" role="img" aria-label={label} className={className ?? "h-[150px] w-[120px] shrink-0"}>
      <defs>
        <clipPath id={id}><path d={body} /></clipPath>
      </defs>
      <path d={body} fill="color-mix(in oklab, var(--sun) 10%, var(--surface))" />
      <g clipPath={`url(#${id})`}>
        <rect x="20" y="30" width="82" height="120" fill={color} style={{ transform: `translateY(${y - 30}px)`, transition: "transform .9s cubic-bezier(.3,1.2,.4,1)" }} />
        <rect x="20" y="30" width="82" height="6" fill="color-mix(in oklab, var(--surface) 35%, transparent)" style={{ transform: `translateY(${y - 30}px)`, transition: "transform .9s cubic-bezier(.3,1.2,.4,1)" }} />
      </g>
      <path d={body} fill="none" stroke="var(--fg)" strokeOpacity=".7" strokeWidth="3" />
      <rect x="30" y="16" width="60" height="14" rx="5" fill="var(--fg)" fillOpacity=".7" />
    </svg>
  );
}
