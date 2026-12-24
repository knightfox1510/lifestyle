"use client";

import { useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

/**
 * The actions for one item behind a ⋯ button, so lists show the content and not a row of buttons under every entry.
 * Children are the menu rows (buttons or small forms with a button); they're styled as rows here.
 */
export function ItemMenu({ label, children, align = "right" }: { label: string; children: ReactNode; align?: "left" | "right" }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t("Actions for {item}", { item: label })} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg">
        <MoreHorizontal className="size-5" aria-hidden />
      </button>
      {open ? (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setOpen(false)} />
          <div
            role="menu"
            // Close after the click has done its work (a form inside still submits); rows marked data-keep-open don't close it.
            onClick={(e) => { if ((e.target as HTMLElement).closest("[data-keep-open]") === null && (e.target as HTMLElement).closest("button,a")) setTimeout(() => setOpen(false), 0); }}
            className={cx(
              "absolute top-10 z-40 w-56 rounded-2xl bg-surface p-1.5 text-[14px] shadow-[0_0_0_1px_var(--border),0_16px_40px_-12px_rgb(0_0_0/0.3)]",
              align === "right" ? "right-0" : "left-0",
              "[&_button]:flex [&_button]:w-full [&_button]:items-center [&_button]:gap-2 [&_button]:rounded-xl [&_button]:px-3 [&_button]:py-2.5 [&_button]:text-left [&_button]:text-[14px] [&_button:hover]:bg-surface-2 [&_a]:flex [&_a]:rounded-xl [&_a]:px-3 [&_a]:py-2.5 [&_a:hover]:bg-surface-2",
            )}
          >
            {children}
          </div>
        </>
      ) : null}
    </div>
  );
}
