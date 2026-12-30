"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { setWaterTarget } from "@/app/(app)/settings/notifications/actions";
import { useSafeTransition } from "@/lib/use-safe";

/** Daily water target in glasses-sized steps, with a suggestion from body weight (about 35 ml per kg). */
export function WaterTarget({ current, weight }: { current: number; weight: number | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [ml, setMl] = useState(current);
  const [pending, start] = useSafeTransition();
  const suggest = weight ? Math.min(4000, Math.max(1500, Math.round((weight * 35) / 250) * 250)) : null;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label={t("Less")} onClick={() => setMl((v) => Math.max(500, v - 250))} className="pressable grid size-11 place-items-center rounded-full bg-surface-2 text-[22px]">−</button>
        <p className="font-display flex-1 text-center text-[34px] tabular-nums">{(ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })}<span className="text-[16px]"> L</span><span className="block font-sans text-[12px] font-normal tracking-normal text-fg-muted">{t("about {n} glasses", { n: Math.round(ml / 250) })}</span></p>
        <button type="button" aria-label={t("More")} onClick={() => setMl((v) => Math.min(6000, v + 250))} className="pressable grid size-11 place-items-center rounded-full bg-surface-2 text-[22px]">+</button>
      </div>
      {suggest && suggest !== ml ? (
        <button type="button" onClick={() => setMl(suggest)} className={cx("text-[12px] text-accent underline")}>{t("Use {l} L (about 35 ml per kg of body weight)", { l: (suggest / 1000).toLocaleString("en-IN") })}</button>
      ) : null}
      <Button className="w-full" pending={pending} disabled={ml === current} onClick={() => start(async () => { const r = await setWaterTarget(ml); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : { kind: "water" }); if (!r.error) router.refresh(); })}>{t("Save water target")}</Button>
    </div>
  );
}
