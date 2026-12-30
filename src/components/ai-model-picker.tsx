"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { CHOICE_LABEL, MODEL_CHOICES, TIERS, TIER_LABEL, type ModelChoice, type Tier, type TierModels } from "@/lib/ai/tiers";
import type { ActionResult } from "@/lib/types";
import { useSafeTransition } from "@/lib/use-safe";

/** Rough ₹ per 100 uses of each tier on each model (typical prompt sizes; Google's list prices). */
const PER_100: Record<Tier, Record<Exclude<ModelChoice, "auto">, number>> = {
  everyday: { lite: 10, flash: 20, pro: 110 },
  planning: { lite: 25, flash: 50, pro: 250 },
  health: { lite: 40, flash: 90, pro: 450 },
};
const AUTO_HINT: Record<Tier, string> = {
  everyday: "Flash for meals and photos, Flash-Lite for labels and receipts",
  planning: "Flash",
  health: "Flash, or Pro if you picked “Best” before",
};

/** Pick a Gemini model per tier, with what each costs and is good at. */
export function AiModelPicker({ value, save, allowPro = true, disabled = false }: { value: TierModels; save: (v: TierModels) => Promise<ActionResult>; allowPro?: boolean; disabled?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [v, setV] = useState<TierModels>(value);
  const changed = TIERS.some((t) => (v[t] ?? "auto") !== (value[t] ?? "auto"));
  return (
    <div className="space-y-4">
      {TIERS.map((t) => (
        <fieldset key={t} disabled={disabled} className="space-y-1.5">
          <legend className="text-[14px] font-semibold">{TIER_LABEL[t].name}</legend>
          <p className="text-[12px] text-fg-muted">{TIER_LABEL[t].what}</p>
          <div role="radiogroup" aria-label={TIER_LABEL[t].name} className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {MODEL_CHOICES.filter((c) => allowPro || c !== "pro").map((c) => {
              const on = (v[t] ?? "auto") === c;
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => setV({ ...v, [t]: c })}
                  className={cx("pressable rounded-2xl px-3 py-2 text-left text-[13px]", on ? "bg-ink text-cream" : "bg-surface-2")}>
                  <span className="block font-semibold">{CHOICE_LABEL[c].split(" (")[0]}</span>
                  <span className={cx("block text-[12px]", on ? "opacity-80" : "text-fg-muted")}>{c === "auto" ? AUTO_HINT[t] : `≈ ₹${PER_100[t][c]} per 100 uses`}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <p className="text-[12px] text-fg-muted">Flash-Lite is fine for reading labels and simple meals; Flash is the best value for most things; Pro is for careful health reasoning and costs about 4–5× Flash. If a model is busy, Daybeat falls back to a lighter one. Typed meals Daybeat already knows are worked out without AI at all.</p>
      <Button disabled={!changed || disabled} pending={pending} onClick={() => start(async () => { const r = await save(v); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) router.refresh(); })}>Save models</Button>
    </div>
  );
}
