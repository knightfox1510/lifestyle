import Link from "next/link";
import type { ReactNode } from "react";
import type { Ring } from "@/modules/engagement/rings";
import { cx } from "@/components/ui";

type T = (key: string, vars?: Record<string, string | number>) => string;

const art = {
  glass: (
    <svg width="34" height="46" viewBox="0 0 34 46" aria-hidden><rect x="12" y="2" width="10" height="7" rx="2" fill="currentColor" opacity=".55" /><path d="M9 12 Q9 9 12 9 H22 Q25 9 25 12 V40 Q25 44 21 44 H13 Q9 44 9 40Z" fill="currentColor" opacity=".35" /><path d="M9 26 H25 V40 Q25 44 21 44 H13 Q9 44 9 40Z" fill="currentColor" className="origin-bottom [animation:fx-squish_.8s_.3s_ease-out_both]" /></svg>
  ),
  bowl: (
    <svg width="44" height="34" viewBox="0 0 44 34" aria-hidden><path d="M2 14 H42 A20 18 0 0 1 2 14Z" fill="var(--cream)" /><path d="M12 10 q2 -6 0 -9 M22 10 q2 -6 0 -9 M32 10 q2 -6 0 -9" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" className="[animation:glow_2.4s_ease-in-out_infinite]" /></svg>
  ),
  pill: (
    <svg width="38" height="38" viewBox="0 0 26 26" aria-hidden><rect x="3" y="9" width="20" height="9" rx="4.5" transform="rotate(-35 13 13.5)" fill="currentColor" opacity=".9" /><path d="M13 9.2l5.5 8.3" stroke="var(--green)" strokeWidth="2" /></svg>
  ),
  moon: (
    <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden className="[animation:sway_4s_ease-in-out_infinite]"><path d="M27 6a15 15 0 1 0 7 22A12 12 0 0 1 27 6z" fill="currentColor" /></svg>
  ),
  leaf: (
    <svg width="44" height="50" viewBox="0 0 44 50" aria-hidden className="origin-bottom [animation:sway_4.5s_ease-in-out_infinite]"><path d="M22 48 V26" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><path d="M22 30 C10 30 6 22 8 14 C18 14 22 20 22 30Z" fill="var(--green)" /><path d="M22 24 C34 24 38 16 36 8 C26 8 22 14 22 24Z" fill="var(--mint)" /></svg>
  ),
  clock: (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="16" fill="var(--yellow)" /><circle cx="20" cy="20" r="16" fill="none" stroke="var(--ink)" strokeWidth="2.5" /><path d="M20 11v9l6 4" stroke="var(--ink)" strokeWidth="2.5" fill="none" strokeLinecap="round" className="origin-[20px_20px] [animation:fx-spin-in_.9s_.2s_ease-out_both]" /></svg>
  ),
};

export type BlockItem = { key: string; tone: "blue" | "orange" | "green" | "yellow" | "lilac" | "plain"; label: string; value: string; sub: string; href: string; art: keyof typeof art | ReactNode; done?: boolean; action?: ReactNode };

const TONE: Record<BlockItem["tone"], string> = {
  blue: "bg-blue text-blue-ink",
  orange: "bg-orange text-orange-ink",
  green: "bg-green text-green-ink",
  yellow: "bg-yellow text-yellow-ink",
  lilac: "bg-lilac text-lilac-ink",
  plain: "bg-surface text-fg shadow-[0_0_0_1px_var(--border)]",
};

/** The big colour blocks from the mockup: one per daily goal, plus focus time and free time. */
export function DayBlocks({ items }: { items: BlockItem[] }) {
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
      {items.map((b, i) => (
        <div key={b.key} className={cx("relative h-[128px] overflow-hidden rounded-[22px] p-4 [animation:rise-in_.45s_cubic-bezier(.2,.8,.2,1)_both]", TONE[b.tone], b.done && "is-done")} style={{ animationDelay: `${i * 60}ms` }}>
          <Link href={b.href} className="pressable absolute inset-0 rounded-[22px]" aria-label={`${b.label}: ${b.value}, ${b.sub}`} />
          <p className="pointer-events-none relative text-[12px] font-semibold opacity-85">{b.label}</p>
          <p className="font-display pointer-events-none relative mt-2 text-[32px] leading-none tabular-nums">{b.value}</p>
          <p className="pointer-events-none relative mt-1 truncate pr-12 text-[12px] opacity-90">{b.sub}</p>
          <span className="pointer-events-none absolute right-3 top-3 origin-top-right scale-[.8]">{typeof b.art === "string" && b.art in art ? art[b.art as keyof typeof art] : b.art}</span>
          {b.done ? <span aria-hidden className="pointer-events-none absolute bottom-3 right-3.5 grid size-7 place-items-center rounded-full bg-accent text-[13px] font-bold text-accent-fg [animation:pop_.5s_.5s_ease-out_both]">✓</span> : null}
          {b.action ? <span className="absolute bottom-3 right-3">{b.action}</span> : null}
        </div>
      ))}
    </div>
  );
}

/** A small ring that fills to the readiness score. */
function ReadyRing({ score, color }: { score: number; color: string }) {
  const r = 17, c = 2 * Math.PI * r;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden className="-rotate-90">
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--arc-track)" strokeWidth="6" />
      <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ ["--ring-from" as string]: c, ["--ring-to" as string]: c * (1 - score / 100), animation: "ring-fill 1s cubic-bezier(.3,.8,.3,1) .3s both" }} />
    </svg>
  );
}

/** Glasses drunk count whole glasses; the target rounds up, so 2,900 ml is 12 glasses, never short of it. */
const glasses = (ml: number) => Math.floor(ml / 250);
const glassesTarget = (ml: number) => Math.ceil(ml / 250);
const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}` : `${min}m`);

/** Turns the day's rings (and focus/free time when known) into blocks. Pure, so it can be tested. */
export function blocksFor(opts: {
  rings: Ring[];
  past: boolean;
  t: T;
  nextDose: string | null;
  /** The first late dose and how many are late, so the tile never says "next at 13:30" over a missed 07:00. */
  lateDose?: { name: string; time: string; count: number } | null;
  nextMeal: string | null;
  focus: { minutes: number; goal: string | null } | null;
  free: { minutes: number; best: string | null } | null;
  /** Readiness from wearable data (0–100), shown first. */
  readiness?: number | null;
  waterAction?: ReactNode;
  dateQuery: string;
}): BlockItem[] {
  const { t } = opts;
  const out: BlockItem[] = [];
  if (opts.readiness != null) {
    const s = opts.readiness;
    const call = s >= 70 ? t("Train hard today") : s >= 50 ? t("A normal day") : t("Go easy today");
    const color = s >= 70 ? "var(--green)" : s >= 50 ? "var(--yellow)" : "var(--orange)";
    out.push({ key: "readiness", tone: "plain", label: t("Readiness"), value: String(s), sub: call, href: "/wearables", art: <ReadyRing score={s} color={color} /> });
  }
  for (const r of opts.rings) {
    const done = r.pct >= 1;
    if (r.key === "water") {
      const left = Math.max(0, Math.ceil((r.target - r.value) / 250));
      out.push({ key: "water", tone: "blue", label: t("Water"), value: `${glasses(r.value)}/${glassesTarget(r.target)}`, sub: done ? t("Goal reached") : left === 1 ? t("1 glass to go") : t("{n} glasses to go", { n: left }), href: "/log", art: "glass", done, action: done ? undefined : opts.waterAction });
    } else if (r.key === "food") {
      out.push({ key: "food", tone: "orange", label: t("Meals"), value: `${r.value}/${r.target}`, sub: done ? t("All logged") : opts.nextMeal ? t("next: {meal}", { meal: opts.nextMeal }) : t("Say it or snap it"), href: `/food${opts.dateQuery}`, art: "bowl", done });
    } else if (r.key === "meds") {
      out.push({ key: "meds", tone: "green", label: t("Meds & supplements"), value: `${r.value}/${r.target}`, sub: done ? t("All taken") : opts.lateDose ? t("{n} late · {name} {time}", { n: opts.lateDose.count, name: opts.lateDose.name, time: opts.lateDose.time }) : opts.nextDose ? t("next at {time}", { time: opts.nextDose }) : t("Some still to take"), href: `/medicines${opts.dateQuery}`, art: "pill", done });
    } else {
      out.push({ key: "check", tone: "yellow", label: t("Check-in"), value: done ? t("Done") : opts.past ? t("Not done") : t("Tonight"), sub: done ? t("Thanks for checking in") : t("Ten seconds: mood, energy, sleep"), href: opts.past ? `/checkin${opts.dateQuery}` : "/close", art: "moon", done });
    }
  }
  if (opts.focus) out.push({ key: "focus", tone: "lilac", label: t("Focus"), value: hm(opts.focus.minutes), sub: opts.focus.goal ? t("goal: {goal}", { goal: opts.focus.goal }) : opts.focus.minutes ? t("Nice work") : t("Start a session"), href: "/plan/focus", art: "leaf" });
  if (opts.free) out.push({ key: "free", tone: "plain", label: t("Free time"), value: hm(opts.free.minutes), sub: opts.free.best ? t("best slot {time}", { time: opts.free.best }) : t("No long gaps today"), href: "/plan/tasks", art: "clock" });
  return out;
}
