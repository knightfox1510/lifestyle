import type { CSSProperties, ReactNode } from "react";
import { Flame } from "lucide-react";

/** The sky behind the greeting follows the hour. Only theme colours, so light and dark both work. */
function sky(hour: number): { glow: string; orb: string } {
  if (hour < 6) return { glow: "var(--cat-water)", orb: "var(--cat-water)" };
  if (hour < 11) return { glow: "var(--sun)", orb: "var(--sun)" };
  if (hour < 17) return { glow: "var(--cat-water)", orb: "var(--sun)" };
  if (hour < 20) return { glow: "var(--cat-food)", orb: "var(--sun)" };
  return { glow: "var(--cat-water)", orb: "var(--arc-track)" };
}

/** A small ring that fills to the day's score. */
function ScoreRing({ pct }: { pct: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[60px] shrink-0 place-items-center" role="img" aria-label={`${pct}%`}>
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--arc-track)" strokeWidth="5" />
        <circle
          cx="28" cy="28" r={r} fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c}
          style={{ "--ring-from": c, "--ring-to": c * (1 - Math.min(100, pct) / 100), strokeDashoffset: c * (1 - Math.min(100, pct) / 100), animation: "ring-fill 1.1s cubic-bezier(.3,.8,.3,1) .2s both" } as CSSProperties}
        />
      </svg>
      <span className="text-[13px] font-semibold tabular-nums">{pct}<span className="text-[9px] font-medium text-fg-muted">%</span></span>
    </div>
  );
}

/**
 * Today's top card: a sky that changes with the time of day, the greeting, how much is left,
 * the day's score ring and a flickering streak flame. The date picker goes in `nav`.
 */
export function TodayHero({ hour, nav, title, status, score, streak, streakLabel }: { hour: number; nav: ReactNode; title: string; status: string; score: number | null; streak: number; streakLabel: string }) {
  const s = sky(hour);
  return (
    <header
      className="relative overflow-hidden rounded-[26px] p-4 pb-5 shadow-[0_0_0_1px_var(--border)] sm:p-5"
      style={{ background: `linear-gradient(160deg, color-mix(in oklab, ${s.glow} 16%, var(--surface)) 0%, var(--surface) 70%)` }}
    >
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full [animation:glow_5s_ease-in-out_infinite]" style={{ background: `radial-gradient(circle, color-mix(in oklab, ${s.orb} 45%, transparent), transparent 68%)` }} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          {nav}
          <h1 className="mt-1 text-[28px] font-semibold leading-[1.1] tracking-[-0.035em]">
            {title} <span className="text-fg-muted">{status}</span>
          </h1>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1.5 text-[14px] font-medium tabular-nums shadow-[0_0_0_1px_var(--border)] backdrop-blur" title={streakLabel}>
            <Flame className={`size-4 origin-bottom text-sun ${streak > 0 ? "[animation:flick_1.8s_ease-in-out_infinite]" : "opacity-50"}`} aria-hidden />
            {streak}
          </span>
          {score !== null ? <ScoreRing pct={score} /> : null}
        </div>
      </div>
    </header>
  );
}
