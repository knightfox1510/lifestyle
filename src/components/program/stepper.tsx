"use client";

import { useT } from "@/lib/i18n/client";

/** − value + */
export function Stepper({ label, value, onLess, onMore }: { label: string; value: string; onLess: () => void; onMore: () => void }) {
  const t = useT();
  return (
    <div role="group" aria-label={label} className="flex items-center rounded-full bg-surface-2">
      <button type="button" aria-label={t("Less {x}", { x: label })} onClick={onLess} className="size-9 text-lg">−</button>
      <b className="min-w-11 text-center text-[14px] tabular-nums">{value}</b>
      <button type="button" aria-label={t("More {x}", { x: label })} onClick={onMore} className="size-9 text-lg">+</button>
    </div>
  );
}
