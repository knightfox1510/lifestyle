"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { swapExercise } from "@/app/(app)/body/plan/actions";
import { useSafeTransition } from "@/lib/use-safe";

/** "Swap" on a move: another exercise for the same muscle with your equipment (a machine taken, or one you dislike). */
export function SwapExercise({ ownerId, dow, from, name, options }: { ownerId: string; dow: number; from: string; name: string; options: { id: string; name: string; equipment: string }[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useSafeTransition();
  if (!options.length) return null;
  const pick = (to: string) =>
    start(async () => {
      const r = await swapExercise(ownerId, dow, from, to);
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      if (!r.error) { setOpen(false); router.refresh(); }
    });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t("Swap {x}", { x: name })} className="shrink-0 rounded-full px-1.5 py-1 text-[15px] text-fg-muted">⇄</button>
      {open ? (
        <Sheet open onClose={() => setOpen(false)} title={t("Swap {x}", { x: name })}>
          <ul className="space-y-1.5">
            {options.map((o) => (
              <li key={o.id}>
                <button type="button" disabled={pending} onClick={() => pick(o.id)} className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-left text-[14px] disabled:opacity-50">
                  <span>{o.name}</span><span className="text-[12px] text-fg-muted">{t(o.equipment)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-fg-muted">{t("It stays swapped in this session every week, until you change the plan.")}</p>
        </Sheet>
      ) : null}
    </>
  );
}
