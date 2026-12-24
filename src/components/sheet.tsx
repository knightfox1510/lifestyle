"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

/**
 * A form or detail panel over the page: slides up from the bottom on phones, a centred dialog on wider screens.
 * Same look and motion as the Log sheet. Escape or the backdrop closes it.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef(onClose);
  useEffect(() => { last.current = onClose; });
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && last.current();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="presentation">
      <button type="button" aria-label={t("Close")} className="absolute inset-0 bg-black/35 backdrop-blur-[2px] [animation:fade-in_.15s]" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-bg px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-3 outline-none [animation:sheet-up_.28s_cubic-bezier(.2,.9,.3,1)] md:rounded-[28px] md:px-6 md:pb-6"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border md:hidden" aria-hidden />
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="pressable grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><X className="size-5" aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
