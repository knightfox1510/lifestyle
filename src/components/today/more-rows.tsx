"use client";

import { useState, type ReactNode } from "react";

/** The rest of a list, folded: the button sits at the end and says what it will do next. */
export function MoreRows({ more, less, children }: { more: string; less: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? <ol>{children}</ol> : null}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="pressable py-1 text-[13px] font-medium text-accent">{open ? less : more}</button>
    </>
  );
}
