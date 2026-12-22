"use client";

import { useEffect, useRef, useState } from "react";

const NUM = /^([+\-−]?)(\d[\d,]*)(\.\d+)?(.*)$/;

/**
 * A number that counts up from zero when it first appears ("1,240 kcal", "-0.38", "5/7"):
 * only the leading number moves, the rest stays. With reduced motion it just shows.
 */
export function TickNumber({ text, ms = 700 }: { text: string; ms?: number }) {
  const m = NUM.exec(text);
  const target = m ? Number(`${m[2].replace(/,/g, "")}${m[3] ?? ""}`) : NaN;
  const decimals = m?.[3] ? m[3].length - 1 : 0;
  const [shown, setShown] = useState<number | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (!m || !Number.isFinite(target) || done.current || target === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    done.current = true;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      setShown(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
      else setShown(null);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  if (!m || shown === null) return <>{text}</>;
  const body = shown.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <>
      <span aria-hidden>{m[1]}{body}{m[4]}</span>
      <span className="sr-only">{text}</span>
    </>
  );
}
