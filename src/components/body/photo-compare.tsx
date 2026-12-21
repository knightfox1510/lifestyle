"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Before and after, one on top of the other, with a handle you drag to reveal the change. */
export function PhotoCompare({ before, after }: { before: { url: string; label: string }; after: { url: string; label: string } }) {
  const t = useT();
  const [pos, setPos] = useState(50);
  return (
    <div className="space-y-2">
      <div className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-[18px] bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after.url} alt={after.label} className="absolute inset-0 size-full object-cover" draggable={false} />
        <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={before.url} alt={before.label} className="absolute inset-0 size-full object-cover" draggable={false} />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0/.25)]" style={{ left: `${pos}%` }}>
          <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[13px] font-bold text-ink shadow">⇆</span>
        </div>
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{before.label}</span>
        <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">{after.label}</span>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label={t("Slide between before and after")} className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
      </div>
    </div>
  );
}
