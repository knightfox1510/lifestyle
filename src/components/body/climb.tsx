"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Confetti } from "@/components/today/celebrate";
import { haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { along, camps, climbAt, newlyReached } from "@/modules/body/climb";

// The trail zig-zags up the big peak (viewBox 340 × 180); the summit is at (230, 14).
const TRAIL: [number, number][] = [[30, 170], [150, 152], [95, 124], [190, 104], [150, 78], [215, 56], [230, 22]];
const trailD = `M${TRAIL.map((p) => p.join(",")).join(" L")}`;

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, v: number[]) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} listeners.forEach((f) => f()); };

/**
 * Your weight goal as a mountain: start at the foot, target at the summit, milestones as camps
 * (flags once reached), and you on the trail. A camp or the summit reached since you last looked
 * gets a moment, once per device.
 */
export function Climb({ ownerId, start, target, latest, milestones }: { ownerId: string; start: number; target: number; latest: number; milestones: number[] }) {
  const t = useT();
  const cs = camps(start, target, latest, milestones);
  const now = climbAt(start, target, latest);
  const summit = now >= 1;
  const reached = [...cs.filter((c) => c.reached).map((c) => c.kg), ...(summit ? [target] : [])];
  const key = `hearth:climb:${ownerId}:${start}:${target}`;
  // While hydrating this device's list isn't known yet ("?"): nothing counts as newly reached until it's read.
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "?");
  const known = raw !== "?";
  const seen = raw === null || !known ? null : (JSON.parse(raw) as number[]);
  const fresh = known ? newlyReached(reached, seen) : [];
  const freshKey = fresh.join(",");

  // Remember what's been seen: straight away the first time, after the moment otherwise.
  useEffect(() => {
    if (!known) return;
    if (seen === null) return write(key, reached);
    if (!freshKey) return;
    haptic([15, 50, 15]);
    const id = setTimeout(() => write(key, reached), 4500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, freshKey, seen === null, known]);

  const [cx, cy] = along(TRAIL, now);
  const topFresh = fresh.includes(target) ? null : fresh.at(-1);
  return (
    <div className="relative">
      {fresh.length ? <Confetti seed={`climb${freshKey}`} /> : null}
      <svg viewBox="0 0 340 180" className="h-auto w-full" role="img" aria-label={t("{pct}% of the way from {start} kg to {target} kg", { pct: Math.round(now * 100), start, target })}>
        <defs>
          <linearGradient id="climb-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--sky-top)" /><stop offset="1" stopColor="var(--sky-mid)" /></linearGradient>
        </defs>
        <rect width="340" height="180" rx="18" fill="url(#climb-sky)" />
        <circle cx="300" cy="36" r="16" fill="var(--sky-sun)" className="[animation:glow_5s_ease-in-out_infinite]" />
        <path d="M-10 180 L90 70 L170 180 Z" fill="color-mix(in oklab, var(--green) 35%, var(--surface))" />
        <path d="M0 180 L230 14 L340 180 Z" fill="color-mix(in oklab, var(--green) 55%, var(--surface))" />
        <path d="M230 14 L205 32 L218 30 L226 38 L236 30 L248 34 Z" fill="var(--surface)" opacity=".9" />
        <path d="M200 180 L290 100 L360 180 Z" fill="var(--green)" opacity=".85" />
        <path d={trailD} fill="none" stroke="var(--fg)" strokeOpacity=".22" strokeWidth="2.5" strokeDasharray="3 5" strokeLinecap="round" />
        {/* The part you've climbed, drawn solid. */}
        <path d={trailD} fill="none" stroke="var(--orange)" strokeWidth="3" strokeLinecap="round" pathLength={1} strokeDasharray={`${now} 1`} className="[animation:line-draw_1.2s_ease-out_both]" />
        {cs.map((c) => {
          const [x, y] = along(TRAIL, c.at);
          const isFresh = fresh.includes(c.kg);
          return (
            <g key={c.kg} transform={`translate(${x} ${y})`}>
              {c.reached ? (
                <g className={isFresh ? "origin-bottom [animation:pop_.6s_cubic-bezier(.3,1.5,.5,1)_both]" : undefined}>
                  <line x1="0" y1="0" x2="0" y2="-16" stroke="var(--fg)" strokeWidth="1.5" />
                  <path d="M0 -16 L12 -12 L0 -8 Z" fill="var(--orange)" />
                </g>
              ) : (
                <path d="M-6 0 L0 -9 L6 0 Z" fill="var(--surface)" stroke="var(--fg)" strokeOpacity=".5" strokeWidth="1.2" />
              )}
              <text x={c.reached ? 14 : 9} y="-2" fontSize="9" fontWeight="600" fill="var(--fg)" opacity={c.reached ? 0.9 : 0.55}>{c.kg}</text>
            </g>
          );
        })}
        <g transform="translate(230 14)">
          <line x1="0" y1="0" x2="0" y2="-12" stroke="var(--fg)" strokeWidth="1.5" />
          <path d="M0 -12 L13 -8 L0 -4 Z" fill={summit ? "var(--yellow)" : "var(--surface)"} stroke="var(--fg)" strokeWidth=".8" />
          <text x="16" y="-3" fontSize="10" fontWeight="700" fill="var(--fg)">{target} kg</text>
        </g>
        <text x="30" y="166" fontSize="9" fontWeight="600" fill="var(--fg)" opacity=".7">{start} kg</text>
        {/* You. */}
        <g transform={`translate(${cx} ${cy})`}>
          <g className="motion-safe:[animation:sway_3s_ease-in-out_infinite]">
            <circle r="9" fill="var(--yellow)" opacity=".35" />
            <circle r="5.5" fill="var(--ink)" stroke="var(--cream)" strokeWidth="2" />
          </g>
        </g>
      </svg>
      {fresh.length ? (
        <button type="button" onClick={() => write(key, reached)} role="status" className="absolute inset-x-3 bottom-3 rounded-2xl bg-ink px-4 py-2.5 text-left text-cream shadow-lg [animation:pop_.5s_cubic-bezier(.3,1.5,.5,1)_both]">
          <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-yellow">{fresh.includes(target) ? t("Summit") : t("Camp reached")}</span>
          <span className="font-display block text-[18px] leading-tight">{fresh.includes(target) ? t("You made it to {kg} kg", { kg: target }) : t("{kg} kg flag planted", { kg: topFresh ?? "" })}</span>
        </button>
      ) : null}
    </div>
  );
}
