"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import type { SetupItem } from "@/lib/setup-checklist";
import { SoloButton } from "@/components/solo-toggle";

const KEY = "hearth:setup:dismissed";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

/** "Finish setting up": a ring and the few things left, until all done or you dismiss it on this device. */
export function SetupCard({ items }: { items: SetupItem[] }) {
  const t = useT();
  const dismissed = useSyncExternalStore(subscribe, read, () => "1");
  // Short by default: the next two steps; the rest (done ones too) behind "Show all".
  const [all, setAll] = useState(false);
  const left = items.filter((i) => !i.done);
  if (dismissed || !left.length) return null;
  const pct = (items.length - left.length) / items.length;
  const r = 20, c = 2 * Math.PI * r;
  return (
    <section className="rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]" aria-label={t("Finish setting up")}>
      <div className="flex items-center gap-3">
        <svg width="48" height="48" className="-rotate-90 shrink-0" aria-hidden>
          <circle cx="24" cy="24" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="6" />
          <circle cx="24" cy="24" r={r} fill="none" stroke="var(--green)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{t("Finish setting up")}</p>
          <p className="text-[12px] text-fg-muted">{t("{done} of {n} done · each takes under a minute", { done: items.length - left.length, n: items.length })}</p>
        </div>
        <button type="button" onClick={() => { try { localStorage.setItem(KEY, "1"); } catch {} listeners.forEach((f) => f()); }} aria-label={t("Hide this")} className="pressable grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><X className="size-4" aria-hidden /></button>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {(all ? items : left.slice(0, 2)).map((i) => (
          <li key={i.key} className="flex items-center gap-2">
            <Link href={i.href} className={cx("flex min-w-0 flex-1 items-center gap-3 py-2.5 text-[14px]", i.done && "pointer-events-none text-fg-muted line-through")}>
              <span className={cx("grid size-5 shrink-0 place-items-center rounded-full", i.done ? "bg-green text-cream" : "shadow-[inset_0_0_0_1.5px_var(--border)]")} aria-hidden>{i.done ? <Check className="size-3.5" /> : null}</span>
              <span className="flex-1">{i.label}</span>
              {!i.done && i.key !== "partner" ? <ChevronRight className="size-4 text-fg-muted" aria-hidden /> : null}
            </Link>
            {i.key === "partner" && !i.done ? <SoloButton solo={false} variant="ghost" /> : null}
          </li>
        ))}
      </ul>
      {items.length > 2 ? (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all} className="mt-1 flex items-center gap-1 text-[13px] font-medium text-fg-muted hover:text-fg">
          {all ? t("Show less") : t("Show all {n}", { n: items.length })}
          <ChevronDown className={cx("size-4 transition-transform", all && "rotate-180")} aria-hidden />
        </button>
      ) : null}
    </section>
  );
}
