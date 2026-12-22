"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A sideways scroller that opens with "now" (a 0–1 position across its content) in view, instead of at January. */
export function ScrollToNow({ at, children, className }: { at: number | null; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || at === null || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = Math.max(0, at * el.scrollWidth - el.clientWidth * 0.66);
  }, [at]);
  return <div ref={ref} className={className}>{children}</div>;
}
