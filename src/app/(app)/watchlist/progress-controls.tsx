"use client";


import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { moveProgress, rateItem } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

export function ProgressControls({ itemId, isSeries }: { itemId: string; isSeries: boolean }) {
  const [pending, start] = useSafeTransition();
  const { toast } = useToast();
  const run = (p: () => Promise<{ error?: string }>) => start(async () => { const r = await p(); if (r.error) toast(r.error, { tone: "error" }); });
  if (!isSeries) return null;
  return (
    <div className="flex gap-1">
      <Button size="sm" disabled={pending} onClick={() => run(() => moveProgress(itemId, { episodeDelta: 1 }))}>+1 episode</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => moveProgress(itemId, { episodeDelta: -1 }))} aria-label="Back one episode">−1</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => moveProgress(itemId, { nextSeason: true }))}>Next season</Button>
    </div>
  );
}

export function Stars({ itemId, value }: { itemId: string; value: number | null }) {
  const [pending, start] = useSafeTransition();
  const { toast } = useToast();
  return (
    <span className="inline-flex" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          role="radio"
          aria-checked={value === n}
          disabled={pending}
          onClick={() => start(async () => { const r = await rateItem(itemId, n); if (r.error) toast(r.error, { tone: "error" }); })}
          className={`px-0.5 text-base ${value && n <= value ? "text-series-2" : "text-fg-muted/40"}`}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
        >
          ★
        </button>
      ))}
    </span>
  );
}
