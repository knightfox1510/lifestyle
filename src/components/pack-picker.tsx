"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { PACKS, type PackKey } from "@/modules/packs";
import { applyPacks } from "@/app/(app)/settings/actions";
import { useSafeTransition } from "@/lib/use-safe";

/**
 * "What are you here for?": pick one or more packs and apply. Everything outside them is hidden
 * for you only; nothing is deleted. `auto` applies on each tap (the welcome flow).
 */
export function PackPicker({ initial, auto = false }: { initial: PackKey[]; auto?: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [picked, setPicked] = useState<PackKey[]>(initial);
  const [pending, start] = useSafeTransition();
  const save = (keys: PackKey[]) =>
    start(async () => {
      const r = await applyPacks(keys);
      if (r.error) return void toast(r.error, { tone: "error" });
      if (!auto) toast(r.message ?? t("Saved"));
      router.refresh();
    });
  const flip = (k: PackKey) => {
    const next = picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k];
    setPicked(next);
    if (auto && next.length) save(next);
  };
  return (
    <div className="space-y-3">
      <ul className="grid gap-2 sm:grid-cols-2" role="group" aria-label={t("What are you here for?")}>
        {PACKS.map((p) => {
          const on = picked.includes(p.key);
          return (
            <li key={p.key}>
              <button type="button" aria-pressed={on} onClick={() => flip(p.key)} className={cx("pressable flex w-full items-start gap-3 rounded-[20px] p-3.5 text-left transition-colors", on ? "bg-ink text-cream" : "bg-surface shadow-[0_0_0_1px_var(--border)]")}>
                <span className="text-[26px] leading-none" aria-hidden>{p.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{t(p.title)}</span>
                  <span className={cx("block text-[12px]", on ? "opacity-75" : "text-fg-muted")}>{t(p.detail)}</span>
                </span>
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-yellow text-ink" : "shadow-[inset_0_0_0_1.5px_var(--border)]")} aria-hidden>{on ? <Check className="size-4" /> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!auto ? (
        <Button pending={pending} disabled={!picked.length} onClick={() => save(picked)}>{t("Show just these")}</Button>
      ) : (
        <p className="text-[12px] text-fg-muted">{picked.length ? t("Water and the daily check-in are always there. You can fine-tune each feature below or in Settings later.") : t("Pick at least one.")}</p>
      )}
    </div>
  );
}
