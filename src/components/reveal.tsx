"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";

/**
 * A form behind one clear button, so pages lead with your data instead of empty fields.
 * Starts open when there's nothing yet (the form is the next step), closed otherwise.
 */
export function Reveal({ label, defaultOpen = false, children }: { label: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  if (open) return <>{children}</>;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border bg-surface px-4 py-3.5 text-left text-[15px] font-medium hover:bg-surface-2"
    >
      <span className="grid size-7 place-items-center rounded-full bg-accent text-accent-fg" aria-hidden><Plus className="size-4" /></span>
      {label}
    </button>
  );
}
