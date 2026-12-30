import { LookEmblems } from "@/components/look-emblems";
import type { ReactNode } from "react";
import { Flame, Shield, ShieldOff } from "lucide-react";
import type { Festival } from "@/modules/today/festival";
import { FestiveAir, FestiveGround, FestiveTop } from "@/components/today/festive";
import Link from "next/link";

/**
 * Today's header, as in the agreed mockup: a sky with hills and the sun (the moon after dark),
 * the greeting, the date set big ("Mon. 21"), and the day's load on the right.
 * Colours come from the theme (--sky-*, --hill-*), so dark mode gets the dusk version.
 */
export function TodaySky({ hour, kicker, weekday, day, status, side, streak, streakLabel, rest = "none", restLabel, score, scoreLabel, nav, closed = false, mood = null, festival = null, festivalLabel, line = null }: {
  hour: number;
  /** "Good morning", or whose day it is. */
  kicker: string;
  weekday: string;
  day: string;
  status: string;
  /** Short lines on the right (meetings and free time). */
  side: ReactNode;
  streak: number;
  streakLabel: string;
  /** This week's forgiven miss: a shield while it's still there, a faded one once used. */
  rest?: "available" | "used" | "none";
  restLabel?: { available: string; used: string };
  score: number | null;
  scoreLabel: string;
  nav: ReactNode;
  /** Every goal done: a rainbow and twinkling stars. */
  closed?: boolean;
  /** Today's check-in mood (1–5) sets the weather: clouds on a rough day, clear on a good one. */
  mood?: number | null;
  /** Christmas or Diwali: lights, snow or lanterns, a village on the hill. */
  festival?: Festival | null;
  festivalLabel?: string;
  /** Today's motivational line: the banner's main message. */
  line?: { text: string; href: string; cta: string; change: string } | null;
}) {
  // The day's progress warms the sky: a golden glow around the sun grows with the score.
  const warmth = score === null ? 0 : Math.min(1, score / 100);
  const clouds = mood === null ? 0 : mood <= 2 ? 3 : mood === 3 ? 1 : 0;
  // The sun climbs in the morning and sets in the evening; at night it is the moon (theme colour).
  const sunY = hour < 6 || hour >= 20 ? 128 : 160 - Math.round(36 * Math.sin((Math.min(Math.max(hour, 6), 20) - 6) / 14 * Math.PI));
  return (
    <header className="relative -mx-4 -mt-6 overflow-hidden px-5 pb-5 pt-5 md:mx-0 md:mt-0 md:rounded-[26px]" style={{ background: "linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 58%, var(--bg) 100%)" }}>
      <svg aria-hidden viewBox="0 0 390 236" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-x-0 bottom-0 h-[236px] w-full">
        <g style={{ animation: "rise-in 1s cubic-bezier(.2,.8,.2,1) both" }}>
          <g className="look-emblem look-emblem-classic">
            <circle cx="318" cy={sunY} r="40" fill="var(--sky-sun)" opacity=".28" className="[animation:glow_5s_ease-in-out_infinite]" />
            <circle cx="318" cy={sunY} r="24" fill="var(--sky-sun)" />
          </g>
          {/* Other looks: their own emblem where the sun would be (the Classic group above hides itself). */}
          <g transform={`translate(${318 - 52} ${sunY - 52}) scale(1.3)`} className="[&>.look-emblem-classic]:!hidden"><LookEmblems /></g>
        </g>
        <circle cx="318" cy={sunY} r={70 + 60 * warmth} fill="var(--yellow)" opacity={0.08 + 0.22 * warmth} style={{ transition: "r 1s, opacity 1s" }} />
        {closed ? (
          <g opacity=".55" className="[animation:rise-in_1.2s_ease-out_both]">
            {["var(--orange)", "var(--yellow)", "var(--green)", "var(--blue)", "var(--lilac)"].map((c, i) => (
              <path key={c} d={`M${40 + i * 7} 236 A ${150 - i * 7} ${120 - i * 7} 0 0 1 ${340 - i * 7} 236`} fill="none" stroke={c} strokeWidth="6" />
            ))}
          </g>
        ) : null}
        {closed
          ? [[60, 40], [120, 22], [196, 48], [250, 18], [372, 60], [30, 92]].map(([x, y], i) => (
              <path key={i} d={`M${x} ${y - 6} L${x + 1.6} ${y - 1.6} L${x + 6} ${y} L${x + 1.6} ${y + 1.6} L${x} ${y + 6} L${x - 1.6} ${y + 1.6} L${x - 6} ${y} L${x - 1.6} ${y - 1.6}Z`} fill="var(--yellow)" className="[animation:star-twinkle_2.4s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.35}s`, transformOrigin: `${x}px ${y}px` }} />
            ))
          : null}
        {Array.from({ length: clouds }, (_, i) => (
          <g key={i} className="[animation:cloud-drift_14s_ease-in-out_infinite_alternate]" style={{ animationDelay: `${-i * 8}s` }} opacity={0.75}>
            <path d={`M${40 + i * 110} ${70 + (i % 2) * 26} a14 14 0 0 1 26 -6 a18 18 0 0 1 32 6 a12 12 0 0 1 0 24 h-58 a12 12 0 0 1 0 -24z`} fill="var(--surface)" />
          </g>
        ))}
        <path d="M0 190 C70 150 130 160 200 182 C260 200 320 160 390 176 L390 250 L0 250Z" fill="var(--hill-far)" />
        {festival ? <FestiveGround festival={festival} layer="far" /> : null}
        <path d="M0 214 C80 184 150 204 230 214 C300 222 350 196 390 204 L390 250 L0 250Z" fill="var(--hill-near)" />
        {festival ? <FestiveGround festival={festival} layer="near" /> : null}
      </svg>
      {festival ? <FestiveAir festival={festival} /> : null}
      {festival ? <FestiveTop festival={festival} /> : null}
      <div className="relative">
        <div className="-ml-2 flex items-center justify-between gap-2">{nav}</div>
        <div className="mt-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-fg/75">{kicker}</p>
            <h1 className="text-[56px] leading-[0.9] tracking-[-0.045em]">
              {weekday}<span className="text-orange">.</span> {day}
            </h1>
          </div>
          <div className="pt-1 text-right text-[13px] leading-[1.45] text-fg/80">{side}</div>
        </div>
        {/* The status gets its own line on phones, so the pills below stay on one row; side by side from sm up. */}
        <div className={`mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 ${line ? "pb-3" : "pb-14"}`}>
          {status ? <span className="w-full text-[15px] font-semibold sm:w-auto">{status}</span> : null}
          <span className="inline-flex items-center gap-1 rounded-full bg-surface/85 px-2.5 py-1 text-[13px] font-semibold tabular-nums shadow-[0_0_0_1px_var(--border)] backdrop-blur" title={streakLabel}>
            <Flame className={`size-3.5 origin-bottom text-orange ${streak > 0 ? "[animation:flick_1.8s_ease-in-out_infinite]" : "opacity-50"}`} aria-hidden />
            {streak}
            {rest !== "none" && restLabel ? (
              <span title={restLabel[rest]} aria-label={restLabel[rest]} className="ml-0.5 inline-flex">
                {rest === "available" ? <Shield className="size-3.5 fill-blue/30 text-blue" aria-hidden /> : <ShieldOff className="size-3.5 text-fg-muted/60" aria-hidden />}
              </span>
            ) : null}
          </span>
          {festival && festivalLabel ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface/85 px-2.5 py-1 text-[13px] font-semibold shadow-[0_0_0_1px_var(--border)] backdrop-blur">
              <span aria-hidden>{festival === "christmas" ? "🎄" : "🪔"}</span>
              {festivalLabel}
            </span>
          ) : null}
          {score !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/85 px-2.5 py-1 text-[13px] font-semibold tabular-nums shadow-[0_0_0_1px_var(--border)] backdrop-blur" title={scoreLabel}>
              <span className="relative block h-1.5 w-10 overflow-hidden rounded-full bg-arc-track" aria-hidden><span className="block h-full rounded-full bg-green" style={{ width: `${score}%` }} /></span>
              {score}%
            </span>
          ) : null}
        </div>
        {line ? (
          <div className="mb-12 rounded-[20px] bg-ink px-4 py-3.5 text-cream [animation:rise-in_.6s_ease-out_both]">
            <p className="text-[18px] font-semibold leading-snug tracking-[-0.015em]">{line.text}</p>
            <div className="mt-2.5 flex items-center justify-between gap-3 text-[13px] font-semibold">
              <Link href={line.href} className="pressable rounded-full bg-accent px-3.5 py-1.5 text-accent-fg">{line.cta}</Link>
              <Link href="/motivation" className="underline opacity-70">{line.change}</Link>
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
