"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { planNextWeek } from "@/app/(app)/plan/review-actions";
import { useSafeTransition } from "@/lib/use-safe";

/** Tick what you'll aim for next week; each becomes a task on Monday. */
export function PlanNextWeek({ week, items }: { week: string; items: string[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [picked, setPicked] = useState<string[]>(items.slice(0, 3));
  const [pending, start] = useSafeTransition();
  const [saved, setSaved] = useState(false);
  if (saved) return <p className="rounded-2xl bg-green/15 px-4 py-3 text-[14px]">✓ {t("Planned. You'll see them on Today on Monday.")}</p>;
  return (
    <div className="space-y-2">
      <ul className="space-y-1.5">
        {items.map((x) => {
          const on = picked.includes(x);
          return (
            <li key={x}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => setPicked(on ? picked.filter((p) => p !== x) : [...picked, x])} className="pressable flex w-full items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-left text-[15px]">
                <span className={cx("grid size-5 shrink-0 place-items-center rounded-md", on ? "bg-ink text-cream" : "shadow-[inset_0_0_0_1.5px_var(--border)]")} aria-hidden>{on ? <Check className="size-3.5" /> : null}</span>
                {t(x)}
              </button>
            </li>
          );
        })}
      </ul>
      <Button className="w-full" pending={pending} disabled={!picked.length} onClick={() => start(async () => {
        const r = await planNextWeek(week, picked.map((p) => t(p)));
        if (r.error) return void toast(r.error, { tone: "error" });
        toast(r.message ?? t("Planned"), { kind: "habit" });
        setSaved(true);
        router.refresh();
      })}>{t("Plan next week")}</Button>
    </div>
  );
}
