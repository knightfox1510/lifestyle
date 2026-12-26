"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BookOpen, Check, Dumbbell, Droplet, Egg, Flag, Flame, Heart, Mountain, PiggyBank, Pill, Scale, Shield, Target, Timer, Trophy, Users, UtensilsCrossed, Activity, Lock } from "lucide-react";
import { Confetti } from "@/components/today/celebrate";
import { haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import type { Badge, BadgeGroup, BadgeIcon } from "@/modules/engagement/badges";

const ICON: Record<BadgeIcon, typeof Flame> = { flame: Flame, check: Check, scale: Scale, flag: Flag, mountain: Mountain, egg: Egg, dumbbell: Dumbbell, trophy: Trophy, scale3d: Activity, pill: Pill, utensils: UtensilsCrossed, droplet: Droplet, shield: Shield, book: BookOpen, target: Target, timer: Timer, jar: PiggyBank, heart: Heart, users: Users };
const TONE: Record<BadgeGroup, string> = { showing_up: "var(--orange)", body: "var(--green)", strength: "var(--blue)", health: "var(--lilac)", mind: "var(--yellow)", together: "var(--orange)" };
const GROUP: Record<BadgeGroup, string> = { showing_up: "Showing up", body: "Body", strength: "Strength", health: "Health", mind: "Mind and plans", together: "Together" };
const ORDER: BadgeGroup[] = ["showing_up", "body", "strength", "health", "mind", "together"];

const KEY = "hearth:badges:seen";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const save = (keys: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(keys)); } catch {} listeners.forEach((f) => f()); };

/** One badge: a coloured medal when earned, a grey one with a progress ring when not. */
export function Medal({ badge, fresh = false, size = 64 }: { badge: Badge; fresh?: boolean; size?: number }) {
  const Icon = ICON[badge.icon];
  const tone = TONE[badge.group];
  const pct = badge.value / badge.target;
  const r = size / 2 - 3, c = 2 * Math.PI * r;
  return (
    <span className={cx("relative inline-grid place-items-center", fresh && "[animation:pop_.7s_cubic-bezier(.3,1.5,.5,1)_both]")} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill={badge.earned ? tone : "var(--surface-2)"} stroke={badge.earned ? "var(--ink)" : "var(--border)"} strokeWidth={badge.earned ? 2.5 : 1.5} />
        {!badge.earned && pct > 0 ? <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} /> : null}
      </svg>
      {badge.earned ? <span className="absolute inset-[18%] rounded-full bg-white/20" aria-hidden /> : null}
      {badge.earned ? <Icon className="relative text-ink" style={{ width: size * 0.42, height: size * 0.42 }} aria-hidden /> : pct > 0 ? <Icon className="relative text-fg-muted" style={{ width: size * 0.36, height: size * 0.36 }} aria-hidden /> : <Lock className="relative text-fg-muted/50" style={{ width: size * 0.3, height: size * 0.3 }} aria-hidden />}
      {fresh ? <span className="absolute -inset-2 rounded-full [animation:glow_1.6s_ease-in-out_3]" style={{ boxShadow: `0 0 0 4px ${tone}` }} aria-hidden /> : null}
    </span>
  );
}

/** The whole shelf, by group. Badges earned since you last looked here get a moment, once. */
export function BadgesShelf({ list }: { list: Badge[] }) {
  const t = useT();
  const earned = list.filter((b) => b.earned).map((b) => b.key);
  // While hydrating this device's list isn't known yet ("?"): nothing counts as new until it's read.
  const raw = useSyncExternalStore(subscribe, read, () => "?");
  const known = raw !== "?";
  const seen = raw === null || !known ? null : (JSON.parse(raw) as string[]);
  const fresh = seen === null ? [] : earned.filter((k) => !seen.includes(k));
  const freshKey = fresh.join(",");
  useEffect(() => {
    if (!known) return;
    if (seen === null) return save(earned);
    if (!freshKey) return;
    haptic([15, 50, 15, 50, 25]);
    const id = setTimeout(() => save(earned), 5000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshKey, seen === null, known]);

  return (
    <div className="space-y-5">
      {fresh.length ? <Confetti seed={`badges${freshKey}`} /> : null}
      {fresh.length ? (
        <p role="status" className="rounded-2xl bg-ink px-4 py-3 text-cream [animation:pop_.5s_cubic-bezier(.3,1.5,.5,1)_both]">
          <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-yellow">{fresh.length === 1 ? t("New badge") : t("{n} new badges", { n: fresh.length })}</span>
          <span className="font-display block text-[18px]">{fresh.map((k) => t(list.find((b) => b.key === k)!.title)).join(" · ")}</span>
        </p>
      ) : null}
      {ORDER.map((g) => {
        const items = list.filter((b) => b.group === g);
        if (!items.length) return null;
        return (
          <section key={g} className="space-y-2">
            <h2 className="text-[13px] font-semibold">{t(GROUP[g])} <span className="font-normal text-fg-muted">· {items.filter((b) => b.earned).length}/{items.length}</span></h2>
            <ul className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5">
              {items.map((b) => (
                <li key={b.key} className="flex flex-col items-center text-center" aria-label={`${t(b.title)}: ${b.earned ? t("earned") : t("{v} of {n}", { v: b.value, n: b.target })}`}>
                  <Medal badge={b} fresh={fresh.includes(b.key)} />
                  <p className={cx("mt-1.5 text-[12px] font-semibold leading-tight", !b.earned && "text-fg-muted")}>{t(b.title)}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-fg-muted">{b.earned ? t(b.detail) : t("{v} of {n}", { v: b.value, n: b.target })}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
