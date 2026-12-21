"use client";

import type { CSSProperties } from "react";

/** A small ring-and-sparks burst around whatever it sits in (skipped with reduced motion). */
export function Burst({ color = "var(--accent)" }: { color?: string }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden">
      <span className="absolute inset-0 rounded-full" style={{ background: color, animation: "fx-ring .7s ease-out forwards" }} />
      {Array.from({ length: 10 }, (_, i) => (
        <i
          key={i}
          className="absolute block size-2 rounded-full"
          style={{ left: "50%", top: "50%", margin: "-4px 0 0 -4px", background: i % 2 ? color : "var(--sun)", ["--a" as string]: `${i * 36}deg`, animation: `fx-particle .75s ${0.05 + (i % 3) * 0.03}s ease-out both` } as CSSProperties}
        />
      ))}
    </span>
  );
}
