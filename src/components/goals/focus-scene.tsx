import type { CSSProperties } from "react";
import { GoalMountain } from "@/components/goals/mountain";
import type { FocusTheme } from "@/lib/types";

/**
 * The two ways to watch a focus session.
 *  - climb: the climber goes from one camp to the next on the goal's mountain.
 *  - fire: a fire that burns calmly while you work, its logs burning down.
 * Pure SVG on theme colours, so it renders on the server and in dark mode.
 */
export function FocusScene({ theme, progress, stop, label }: { theme: FocusTheme; progress: number; stop: number; label: string }) {
  if (theme === "climb") {
    // Four camps to the summit: between stop n and n+1 the climber is part-way along.
    const pct = Math.min(100, ((stop + progress) / 4) * 100);
    return <GoalMountain pct={pct} label={label} />;
  }
  return <Fire progress={progress} label={label} />;
}

const SPARKS = [
  { x: 176, dx: -10, d: 0, t: 2.6 },
  { x: 186, dx: 8, d: 0.7, t: 3.1 },
  { x: 192, dx: -4, d: 1.4, t: 2.8 },
  { x: 200, dx: 12, d: 0.3, t: 3.4 },
  { x: 182, dx: 4, d: 1.9, t: 3 },
];

function Fire({ progress, label }: { progress: number; label: string }) {
  // The fire settles as the session goes on: the logs shrink, the flame steadies.
  const logs = 1 - 0.3 * progress;
  const flame = 1 - 0.18 * progress;
  return (
    <svg viewBox="0 0 362 190" role="img" aria-label={label} className="block w-full">
      <defs>
        <radialGradient id="fire-glow" cx="50%" cy="78%" r="55%">
          <stop offset="0" stopColor="var(--sun)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="188" cy="150" r="120" fill="url(#fire-glow)" style={{ animation: "glow 3s ease-in-out infinite" }} />
      <path d="M0 190 V158 Q90 146 188 152 T362 150 V190Z" fill="color-mix(in oklab, var(--accent) 22%, var(--surface))" />
      {[
        [40, 40, 0.5],
        [310, 28, 0.35],
        [96, 18, 0.4],
        [270, 66, 0.3],
        [150, 54, 0.25],
      ].map(([x, y, o], i) => (
        <circle key={i} cx={x} cy={y} r="1.6" fill="var(--fg)" opacity={o} />
      ))}
      <g style={{ transformOrigin: "188px 152px", transform: `scale(${flame})`, transition: "transform 1s linear" }}>
        <g style={{ transformOrigin: "188px 152px", animation: "flick 1.6s ease-in-out infinite" }}>
          <path d="M188 70 C 160 104 152 128 168 148 C 176 156 200 156 208 148 C 224 128 216 104 188 70Z" fill="var(--danger)" opacity=".92" />
          <path d="M188 92 C 172 114 170 132 180 146 C 185 152 191 152 196 146 C 206 132 204 114 188 92Z" fill="var(--sun)" />
          <path d="M188 118 C 181 130 181 140 186 146 C 188 148 189 148 190 146 C 195 140 195 130 188 118Z" fill="var(--surface)" opacity=".85" />
        </g>
      </g>
      {SPARKS.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy="118"
          r="1.8"
          fill="var(--sun)"
          className="motion-reduce:hidden"
          style={{ ["--dx" as string]: `${s.dx}px`, animation: `spark ${s.t}s ${s.d}s ease-out infinite`, opacity: 0 } as CSSProperties}
        />
      ))}
      <g style={{ transformOrigin: "188px 156px", transform: `scaleY(${logs})`, transition: "transform 1s linear" }}>
        <rect x="150" y="150" width="76" height="10" rx="5" fill="color-mix(in oklab, var(--fg) 55%, var(--surface))" transform="rotate(-8 188 155)" />
        <rect x="150" y="150" width="76" height="10" rx="5" fill="color-mix(in oklab, var(--fg) 70%, var(--surface))" transform="rotate(8 188 155)" />
      </g>
    </svg>
  );
}
