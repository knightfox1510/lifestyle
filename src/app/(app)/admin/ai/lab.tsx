"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { runFoodLabAction } from "../actions";
import type { LabConfig, LabRow } from "@/lib/ai/food-lab";
import { useSafeTransition } from "@/lib/use-safe";

const OPTIONS: { config: LabConfig; label: string; approx: number }[] = [
  { config: { model: "lite", thinking: "minimal" }, label: "Flash-Lite", approx: 3 },
  { config: { model: "flash", thinking: "minimal" }, label: "Flash, minimal thinking", approx: 5 },
  { config: { model: "flash", thinking: "low" }, label: "Flash, low thinking (today’s default)", approx: 6 },
  { config: { model: "pro", thinking: "low" }, label: "Pro", approx: 30 },
];
const name = (c: LabConfig) => OPTIONS.find((o) => o.config.model === c.model && o.config.thinking === c.thinking)?.label ?? `${c.model} ${c.thinking}`;

/** Runs the 25 reference meals through chosen models on the app's key; shows accuracy and cost. */
export function FoodLab({ last, local }: { last: { at: string; rows: LabRow[] } | null; local: { handled: number; inRange: number; meals: number } }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [picked, setPicked] = useState<number[]>([0, 2]);
  const rows = last?.rows ?? [];
  const cost = picked.reduce((a, i) => a + OPTIONS[i].approx, 0);
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-fg-muted">25 everyday meals with reference calorie ranges, run exactly as the app logs them (same prompt, same food data). Daybeat’s free local parser already handles <b>{local.handled} of {local.meals}</b> without AI, all in range.</p>
      <div className="flex flex-wrap gap-1.5">
        {OPTIONS.map((o, i) => (
          <button key={o.label} type="button" aria-pressed={picked.includes(i)} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}
            className={cx("pressable rounded-full px-3.5 py-2 text-[13px] font-medium", picked.includes(i) ? "bg-ink text-cream" : "bg-surface-2")}>{o.label}</button>
        ))}
      </div>
      <Button pending={pending} disabled={!picked.length} onClick={() => start(async () => {
        const r = await runFoodLabAction(picked.map((i) => OPTIONS[i].config));
        toast(r.error ?? "Lab finished.", r.error ? { tone: "error" } : undefined);
        router.refresh();
      })}>Run the lab (≈ ₹{cost} on your key, about a minute)</Button>
      {rows.length ? (
        <div className="overflow-x-auto">
          <p suppressHydrationWarning className="text-[12px] text-fg-muted">Last run {new Date(last!.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-muted"><tr><th className="py-1 pr-3 font-medium">Model</th><th className="pr-3 text-right font-medium">In range</th><th className="pr-3 text-right font-medium">Avg miss</th><th className="pr-3 text-right font-medium">₹ / meal</th><th className="pr-3 text-right font-medium">With local parser</th><th className="text-right font-medium">Time</th></tr></thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={name(r.config)} className="align-top">
                  <td className="py-1.5 pr-3"><b>{name(r.config)}</b><span className="block text-[12px] text-fg-muted">~{r.avgTokens.input} in · {r.avgTokens.output} out · {r.avgTokens.thinking} thinking{r.failed ? ` · ${r.failed} failed` : ""}</span>{r.misses.length ? <details className="text-[12px] text-fg-muted"><summary className="cursor-pointer">{r.misses.length} outside the range</summary>{r.misses.map((m) => <span key={m} className="block">{m}</span>)}</details> : null}</td>
                  <td className="pr-3 text-right tabular-nums">{r.inRange}/{r.meals}</td>
                  <td className="pr-3 text-right tabular-nums">{r.avgMissPct}%</td>
                  <td className="pr-3 text-right tabular-nums">₹{r.inrPerMeal.toFixed(3)}</td>
                  <td className="pr-3 text-right tabular-nums">{r.withLocal.inRange}/{r.meals} · ₹{r.withLocal.inrPerMeal.toFixed(3)}</td>
                  <td className="text-right tabular-nums">{(r.avgMs / 1000).toFixed(1)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[12px] text-fg-muted">“Avg miss”: how far outside the reference range, on average (0% = always inside). “With local parser”: the real app, where known meals skip the AI.</p>
        </div>
      ) : null}
    </div>
  );
}
