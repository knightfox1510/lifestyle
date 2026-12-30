"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Select, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { grantPlus, setAiAccess, setTrialDays } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

function useRun() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return { pending, run: (f: () => Promise<{ error?: string; message?: string }>) => start(async () => { const r = await f(); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); router.refresh(); }) };
}

/** Who gets AI on the app's key: everyone, or Plus households only. */
export function AiAccessSwitch({ mode }: { mode: "everyone" | "plus" }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="Who gets AI">
      {(["everyone", "plus"] as const).map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={pending} onClick={() => mode !== m && run(() => setAiAccess(m))} className={cx("pressable rounded-full px-4 py-2 text-[14px] font-semibold", mode === m ? "bg-ink text-cream" : "bg-surface-2")}>
          {m === "everyone" ? "Everyone" : "Plus only"}
        </button>
      ))}
    </div>
  );
}

/** Give a household Plus by hand (a gift, a payment by UPI, a tester). */
export function GrantPlus({ households }: { households: { id: string; name: string; plusUntil: string | null }[] }) {
  const { pending, run } = useRun();
  const [id, setId] = useState(households[0]?.id ?? "");
  const [days, setDays] = useState("30");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={id} onChange={(e) => setId(e.target.value)} aria-label="Household" className="min-w-48 flex-1">
        {households.map((h) => <option key={h.id} value={h.id}>{h.name}{h.plusUntil ? ` · Plus to ${h.plusUntil}` : ""}</option>)}
      </Select>
      <Input type="number" min={0} max={3660} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days" className="w-24" />
      <Button pending={pending} disabled={!id} onClick={() => run(() => grantPlus(id, Number(days)))}>{Number(days) === 0 ? "End Plus" : "Give Plus"}</Button>
    </div>
  );
}

/** Free Plus days for new households. */
export function TrialDays({ days }: { days: number }) {
  const { pending, run } = useRun();
  const [v, setV] = useState(String(days));
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14px]">
      <span>Free trial for new households:</span>
      <Input type="number" min={0} max={90} value={v} onChange={(e) => setV(e.target.value)} aria-label="Trial days" className="w-20" />
      <span>days</span>
      <Button size="sm" variant="secondary" pending={pending} disabled={Number(v) === days} onClick={() => run(() => setTrialDays(Number(v)))}>Save</Button>
    </div>
  );
}
