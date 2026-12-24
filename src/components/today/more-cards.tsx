"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

/* "More on your day": the first group shows; the rest fold behind one button, remembered on this device. */
const KEY = "hearth:today:more-open";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

export function MoreCards({ first, rest, restCount }: { first: ReactNode; rest: ReactNode; restCount: number }) {
  const t = useT();
  const open = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => { try { localStorage.setItem(KEY, open ? "0" : "1"); } catch {} listeners.forEach((f) => f()); };
  return (
    <>
      {first}
      {restCount ? (
        <>
          <div className={cx("space-y-2.5", !open && "hidden")}>{rest}</div>
          <button type="button" onClick={toggle} aria-expanded={open} className="pressable flex w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-2 py-3 text-[14px] font-medium text-fg-muted hover:text-fg">
            {open ? t("Show fewer cards") : t("Show {n} more cards", { n: restCount })}
            <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </>
      ) : null}
    </>
  );
}
