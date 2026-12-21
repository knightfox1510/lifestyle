import type { ReactNode } from "react";

export type FuelPart = { key: string; label: string; value: number; goal: number | null; color: string };

/**
 * The fuel ring: one ring per target, outside in (calories, protein, carbs, fat), each filling
 * towards its goal and drawing on when it appears. The middle shows whatever is passed as children.
 */
export function FuelRing({ parts, size = 150, label, children }: { parts: FuelPart[]; size?: number; label: string; children?: ReactNode }) {
  const stroke = Math.max(6, Math.round(size / 19));
  const gap = 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90">
        {parts.map((p, i) => {
          const r = size / 2 - stroke / 2 - i * (stroke + gap);
          const c = 2 * Math.PI * r;
          const pct = p.goal ? Math.min(1, p.value / p.goal) : 0;
          const over = p.goal ? p.value > p.goal * 1.1 : false;
          return (
            <g key={p.key}>
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeOpacity=".18" strokeWidth={stroke} />
              <circle
                cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - pct)}
                style={{ ["--ring-from" as string]: c, ["--ring-to" as string]: c * (1 - pct), animation: `ring-fill 1.1s cubic-bezier(.3,.8,.3,1) ${0.1 + i * 0.12}s both` }}
                opacity={pct ? 1 : 0}
              />
              {over ? <circle cx={size / 2 + r} cy={size / 2} r={stroke / 2 + 1.5} fill="var(--danger)" /> : null}
            </g>
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
