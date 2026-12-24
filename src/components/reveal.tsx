"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { Sheet } from "@/components/sheet";

/** The dashed "+ …" button that leads to a form. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border bg-surface px-4 py-3.5 text-left text-[15px] font-medium hover:bg-surface-2"
    >
      <span className="grid size-7 place-items-center rounded-full bg-accent text-accent-fg" aria-hidden><Plus className="size-4" /></span>
      {label}
    </button>
  );
}

/**
 * A form behind one clear button, so pages lead with your data instead of empty fields. The form opens in a sheet
 * (from the bottom on phones, centred on wider screens) and stays open for the next entry until you close it.
 * With nothing yet (`defaultOpen`), the form sits right on the page instead: it is the next step.
 */
export function Reveal({ label, defaultOpen = false, children }: { label: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (defaultOpen) return <>{children}</>;
  return (
    <>
      <AddButton label={label} onClick={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>{children}</Sheet>
    </>
  );
}
