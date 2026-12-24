"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { isLook } from "@/lib/looks";

/* Gentle motion for some looks: snow (Winter), petals (Garden), bubbles (Ocean). Off with reduced motion,
   off on this device if you turn it off in Settings, paused while the tab is hidden. Never blocks a tap. */
export const MOTION_KEY = "hearth:look:motion";
const listeners = new Set<() => void>();
export const lookChanged = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const readLook = () => document.documentElement.dataset.look ?? "classic";
const readMotion = () => { try { return localStorage.getItem(MOTION_KEY) !== "off"; } catch { return true; } };

type P = { x: number; y: number; r: number; vx: number; vy: number; a: number; spin: number; phase: number };

export function LookAmbient() {
  const look = useSyncExternalStore(subscribe, readLook, () => "classic");
  const motion = useSyncExternalStore(subscribe, readMotion, () => false);
  const ref = useRef<HTMLCanvasElement>(null);
  const kind = look === "winter" ? "snow" : look === "garden" ? "petals" : look === "ocean" ? "bubbles" : null;

  useEffect(() => {
    const c = ref.current;
    if (!c || !kind || !motion || !isLook(look) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0, h = 0;
    const size = () => { w = innerWidth; h = innerHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size();
    addEventListener("resize", size);
    const n = Math.round(Math.min(70, (w * h) / (kind === "snow" ? 16000 : 30000)));
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const make = (fresh: boolean): P => ({
      x: rnd(0, w),
      y: fresh ? rnd(0, h) : kind === "bubbles" ? h + 10 : -10,
      r: kind === "snow" ? rnd(1.2, 3.4) : kind === "petals" ? rnd(3.5, 6) : rnd(3, 8),
      vx: rnd(-0.25, 0.25),
      vy: kind === "bubbles" ? -rnd(0.25, 0.6) : kind === "snow" ? rnd(0.35, 0.95) : rnd(0.3, 0.7),
      a: rnd(0.35, 0.85),
      spin: rnd(0, Math.PI * 2),
      phase: rnd(0, 1000),
    });
    const ps = Array.from({ length: n }, () => make(true));
    const dark = () => getComputedStyle(document.documentElement).colorScheme === "dark";
    let raf = 0, t = 0;
    const tick = () => {
      t += 1;
      ctx.clearRect(0, 0, w, h);
      const d = dark();
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.x += p.vx + Math.sin((t + p.phase) / 60) * 0.3;
        p.y += p.vy;
        p.spin += 0.01;
        if (p.y > h + 12 || p.y < -14 || p.x < -14 || p.x > w + 14) { ps[i] = make(false); continue; }
        ctx.globalAlpha = p.a;
        if (kind === "snow") {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff"; ctx.fill();
          // A faint blue edge so flakes still show on pale paper.
          if (!d) { ctx.strokeStyle = "rgba(90,125,160,.45)"; ctx.lineWidth = 0.8; ctx.stroke(); }
        } else if (kind === "petals") {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin + Math.sin((t + p.phase) / 40));
          ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
          ctx.fillStyle = d ? "#e9a3ba" : "#f2a7bf"; ctx.fill(); ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.strokeStyle = d ? "rgba(140,220,235,.55)" : "rgba(14,116,144,.35)"; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.beginPath(); ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.25, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); };
    document.addEventListener("visibilitychange", vis);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", size); document.removeEventListener("visibilitychange", vis); ctx.clearRect(0, 0, w, h); };
  }, [kind, motion, look]);

  if (!kind || !motion) return null;
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[5] h-dvh w-screen print:hidden" />;
}
