"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { setStepsTarget } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

/** A daily step target in steps of 500, with a nudge from your recent average (a little above it). */
export function StepsTarget({ current, average }: { current: number | null; average: number | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const suggest = average ? Math.min(15000, Math.max(5000, Math.ceil((average + 1000) / 500) * 500)) : 8000;
  const [steps, setSteps] = useState(current ?? suggest);
  const [pending, start] = useSafeTransition();
  const save = (v: number | null) => start(async () => { const r = await setStepsTarget(v); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) router.refresh(); });
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label={t("Less")} onClick={() => setSteps((v) => Math.max(1000, v - 500))} className="pressable grid size-11 place-items-center rounded-full bg-surface-2 text-[22px]">−</button>
        <p className="font-display flex-1 text-center text-[34px] tabular-nums">{steps.toLocaleString("en-IN")}<span className="block font-sans text-[12px] font-normal tracking-normal text-fg-muted">{t("steps a day")}</span></p>
        <button type="button" aria-label={t("More")} onClick={() => setSteps((v) => Math.min(50000, v + 500))} className="pressable grid size-11 place-items-center rounded-full bg-surface-2 text-[22px]">+</button>
      </div>
      {average ? <p className="text-center text-[12px] text-fg-muted">{t("Your last 4 weeks: about {n} a day. A little above that is a good next step.", { n: average.toLocaleString("en-IN") })}</p> : null}
      <div className="flex gap-2">
        <Button className="flex-1" pending={pending} disabled={steps === current} onClick={() => save(steps)}>{t("Save step target")}</Button>
        {current ? <Button variant="secondary" disabled={pending} onClick={() => save(null)}>{t("Clear")}</Button> : null}
      </div>
    </div>
  );
}
