import type { CSSProperties, ReactNode } from "react";
import { TickNumber } from "@/components/tick-number";
import { cx, type Tone } from "@/components/ui";
import { LookEmblems } from "@/components/look-emblems";

/** Solid colour fills with the ink that reads on them (the mockup's blocks). */
export const BLOCK_CLASS: Record<Tone, string> = {
  blue: "bg-blue text-blue-ink",
  orange: "bg-orange text-orange-ink",
  green: "bg-green text-green-ink",
  yellow: "bg-yellow text-yellow-ink",
  lilac: "bg-lilac text-lilac-ink",
};

/** A solid colour block card. */
export function Block({ tone, className, children, style }: { tone: Tone; className?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section className={cx("relative overflow-hidden rounded-[22px] p-4", BLOCK_CLASS[tone], className)} style={style}>
      {children}
    </section>
  );
}

/** The dark card from the mockup ("NEXT MILESTONES", "NEXT WEEK'S THREE"): ink fill, cream text, a yellow kicker. */
export function InkCard({ kicker, aside, children, className }: { kicker: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("ink-card rounded-[22px] bg-ink p-4 text-cream shadow-[0_0_0_1px_rgb(255_255_255/0.08)]", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-yellow">{kicker}</p>
        {aside ? <div className="text-[12px] text-cream/60">{aside}</div> : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** A row of small colour blocks with a big number each (the weekly review's 5/7 · 3/4 · 9h40 · 7h05). */
export function StatChips({ items }: { items: { tone: Tone; value: string; label: string }[] }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}>
      {items.map((s, i) => (
        <div key={s.label} className={cx("rounded-[18px] px-3 py-2.5 [animation:rise-in_.4s_cubic-bezier(.2,.8,.2,1)_both]", BLOCK_CLASS[s.tone])} style={{ animationDelay: `${i * 60}ms` }}>
          <p className="font-display truncate text-[19px] leading-none tabular-nums"><TickNumber text={s.value} /></p>
          <p className="mt-1 truncate text-[12px] font-semibold">{s.label}</p>
        </div>
      ))}
    </div>
  );
}

/** Hills and an optional climbing path with flags, drawn in theme colours. */
function Scene({ variant }: { variant: "hills" | "peaks" }) {
  return (
    <svg aria-hidden viewBox="0 10 390 160" preserveAspectRatio="xMidYMax slice" className={cx("pointer-events-none absolute inset-x-0 bottom-0 w-full", variant === "peaks" ? "h-[118px]" : "h-[118px] md:h-[88px]")}>
      {variant === "peaks" ? (
        <>
          <path d="M0 150 L70 84 L110 112 L180 52 L260 120 L320 92 L390 130 L390 170 L0 170Z" fill="var(--hill-far)" opacity=".55" />
          <path d="M0 170 L90 112 L150 140 L230 96 L390 150 L390 170Z" fill="var(--hill-far)" />
          <path d="M20 160 C80 140 120 142 170 124 C220 106 260 112 320 84" fill="none" stroke="var(--hill-near)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
          {[[180, 52, "var(--cat-meds)"], [260, 120, "var(--yellow)"], [320, 92, "var(--lilac)"]].map(([x, y, c], i) => (
            <g key={i} className="origin-bottom [animation:rise-in_.6s_ease-out_both]" style={{ animationDelay: `${300 + i * 120}ms` }}>
              <path d={`M${x} ${y} v-26`} stroke="var(--fg)" strokeWidth="2" />
              <path d={`M${x} ${Number(y) - 26} l15 5 l-15 5z`} fill={String(c)} className="[animation:sway_3s_ease-in-out_infinite]" style={{ transformOrigin: `${x}px ${Number(y) - 21}px` }} />
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M0 120 C60 90 120 100 190 116 C250 128 320 94 390 106 L390 170 L0 170Z" fill="var(--hill-far)" />
          <path d="M0 140 C80 120 160 136 240 140 C310 144 350 128 390 132 L390 170 L0 170Z" fill="var(--hill-near)" />
        </>
      )}
    </svg>
  );
}

/**
 * A screen's top, as in the mockup: a soft sky, hills (or peaks with flags) and a big display title
 * with an orange full stop. It bleeds to the screen edges on phones.
 */
export function ScreenHero({ kicker, title, subtitle, scene = "hills", children, height = 150, inline = false, compact = false }: { kicker?: string; title: ReactNode; subtitle?: ReactNode; scene?: "hills" | "peaks"; children?: ReactNode; height?: number; /** A card inside the page instead of the screen top. */ inline?: boolean; /** On phones: no subtitle and a shorter scene, so the data starts higher (tabbed screens people check daily). */ compact?: boolean }) {
  const Tag = inline ? "section" : "header";
  return (
    <Tag className={cx("relative overflow-hidden px-5 pt-5", inline ? "rounded-[22px] shadow-[0_0_0_1px_var(--border)]" : "-mx-4 -mt-6 mb-4 max-sm:pt-4 sm:min-h-[var(--hero-h)] md:mx-0 md:mt-0 md:rounded-[26px]")} style={{ minHeight: inline ? height : undefined, ["--hero-h" as string]: `${height}px`, background: "linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 60%, var(--bg) 100%)" }}>
      <svg aria-hidden width="80" height="80" viewBox="0 0 80 80" className={cx("pointer-events-none absolute right-4 top-3", !inline && "max-sm:right-2 max-sm:top-2 max-sm:size-14")}>
        <LookEmblems />
      </svg>
      <Scene variant={scene} />
      {/* The title keeps clear of the sun (top right); long titles wrap instead of running under it. */}
      {/* On phones the scene is shorter, so the page's own content starts higher; full size from sm up. */}
      <div className={cx("relative", scene === "peaks" ? (inline ? "pb-28" : compact ? "pb-9 sm:pb-28" : "pb-16 sm:pb-28") : inline ? "pb-16" : compact ? "pb-6 sm:pb-16 md:pb-24" : "pb-9 sm:pb-16 md:pb-24")}>
        {kicker ? <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg/70">{kicker}</p> : null}
        {inline ? (
          <h2 className="pr-[72px] font-display text-[32px] leading-[0.95]">{title}<span className="text-orange">.</span></h2>
        ) : (
          <h1 className="pr-[60px] text-[34px] leading-[0.95] tracking-[-0.04em] sm:pr-[72px] sm:text-[40px]">{title}<span className="text-orange">.</span></h1>
        )}
        {subtitle ? <p className={cx("mt-2 max-w-[36ch] pr-[72px] text-[13px] text-fg/75 sm:pr-0", compact && "max-sm:hidden")}>{subtitle}</p> : null}
        {children}
      </div>
    </Tag>
  );
}
