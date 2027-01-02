"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { deleteFood } from "@/app/(app)/food/actions";
import type { DayMealSlot, Meal, Slot } from "@/modules/recomp/meals";
import { mealOver } from "@/modules/recomp/schedule";
import { logPlanMeal, setMealPick } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const SLOT_LABEL: Record<Slot, string> = { breakfast: "Breakfast", lunch: "Lunch", snack: "Snack", dinner: "Dinner" };

/**
 * The plan's meals for today: what to eat at each meal, Swap for something similar, Log it into Food. Logged meals
 * show what was really eaten; the rest rebalance around it. `compact` (Today) shows the next meal, the rest folded.
 */
export function MealList({ slots, extras = [], ownerId, date, canSwap, canLog, compact = false, now }: { slots: DayMealSlot[]; extras?: Meal[]; ownerId: string; date: string; canSwap: boolean; canLog: boolean; compact?: boolean; /** Minutes from midnight: a meal long past is not offered as the next one. */ now?: number }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [swapping, setSwapping] = useState<Slot | null>(null);
  const [all, setAll] = useState(!compact);
  const next = slots.find((s) => s.state === "planned" && (now === undefined || !mealOver(s.slot, now))) ?? slots.find((s) => s.state === "planned");
  const shown = all ? slots : next ? [next] : [];

  const swap = (slot: Slot, id: string | null) =>
    start(async () => {
      const r = await setMealPick(ownerId, date, slot, id);
      if (r.error) toast(r.error, { tone: "error" });
      setSwapping(null);
      router.refresh();
    });
  const log = (slot: Slot, id: string) =>
    start(async () => {
      const r = await logPlanMeal(ownerId, slot, id);
      if (r.error) toast(r.error, { tone: "error" });
      else toast(r.message ?? t("Logged."), { kind: "food", undo: r.id ? async () => { await deleteFood(r.id!, ownerId); router.refresh(); } : undefined });
      router.refresh();
    });

  return (
    <div className="space-y-2">
      {shown.map((s) => (
        <div key={s.slot} className={cx("rounded-2xl p-3", s.state === "eaten" ? "bg-surface-2/50" : s.state === "out" ? "bg-yellow/20" : "bg-orange/10")}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-fg-muted">{t(SLOT_LABEL[s.slot])}{compact && !all ? ` · ${t("next")}` : ""}</p>
              {s.state === "eaten" ? (
                <p className="text-[14px]">✓ {t("Logged")} · {s.eaten!.kcal} kcal · {s.eaten!.protein} g {t("protein")}</p>
              ) : s.state === "out" ? (
                <p className="text-[14px]">{t("Eating out · about {n} kcal left for it", { n: s.budget })}</p>
              ) : s.meal ? (
                <>
                  <p className="text-[15px] font-medium leading-snug">{s.meal.name}</p>
                  <p className="text-[12px] text-fg-muted">{s.meal.portion} · {s.meal.kcal} kcal · {s.meal.protein} g {t("protein")}</p>
                </>
              ) : <p className="text-[14px] text-fg-muted">{t("Nothing suits; log what you eat.")}</p>}
            </div>
            {s.state === "planned" && s.meal ? (
              <span className="flex shrink-0 gap-1">
                {canSwap ? <Button size="sm" variant="ghost" disabled={pending} aria-expanded={swapping === s.slot} onClick={() => setSwapping(swapping === s.slot ? null : s.slot)}>{t("Swap")}</Button> : null}
                {canLog ? <Button size="sm" variant="secondary" disabled={pending} onClick={() => log(s.slot, s.meal!.id)} aria-label={t("Log {name}", { name: s.meal.name })}>{t("Log it")}</Button> : null}
              </span>
            ) : null}
          </div>
          {swapping === s.slot ? (
            <ul className="mt-2 space-y-1 border-t border-border pt-2" aria-label={t("Swap {meal}", { meal: t(SLOT_LABEL[s.slot]) })}>
              {s.alternatives.map((a) => (
                <li key={a.id}>
                  <button type="button" disabled={pending} onClick={() => swap(s.slot, a.id)} className="flex w-full items-baseline justify-between gap-2 rounded-xl px-2 py-2 text-left hover:bg-surface-2">
                    <span className="min-w-0"><span className="block text-[14px]">{a.name}</span><span className="block text-[12px] text-fg-muted">{a.portion}</span></span>
                    <span className="shrink-0 text-[12px] tabular-nums text-fg-muted">{a.kcal} kcal · {a.protein} g</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
      {all && extras.length ? (
        <div className="rounded-2xl bg-accent-soft/50 p-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-fg-muted">{t("To reach today's targets, add")}</p>
          <ul className="mt-1 divide-y divide-border">
            {extras.map((x) => (
              <li key={x.id} className="flex items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1 text-[14px]">{x.name} <span className="text-[12px] text-fg-muted">· {x.portion} · {x.kcal} kcal · {x.protein} g</span></span>
                {canLog ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => log("snack", x.id)} aria-label={t("Log {name}", { name: x.name })}>{t("Log it")}</Button> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {compact ? (
        <button type="button" onClick={() => setAll(!all)} className="text-[13px] font-medium text-accent">{all ? t("Show less") : t("All meals today")}</button>
      ) : null}
    </div>
  );
}
