"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { logPlanMeal } from "@/app/(app)/body/plan/actions";
import { deleteFood } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const KEY = "hearth:plan-line-hidden";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
const hidden = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

/** The plan's suggestion for the next meal, on one line. ✕ puts it away for today. */
export function PlanLine({ slot, mealId, name, ownerId, date, canLog }: { slot: string; mealId: string; name: string; ownerId: string; date: string; canLog: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const mark = `${date}:${slot}`;
  if (useSyncExternalStore(subscribe, hidden, () => "") === mark) return null;
  const log = () =>
    start(async () => {
      const r = await logPlanMeal(ownerId, slot, mealId);
      if (r.error) toast(r.error, { tone: "error" });
      else toast(r.message ?? t("Logged."), { kind: "food", undo: r.id ? async () => { await deleteFood(r.id!, ownerId); router.refresh(); } : undefined });
      router.refresh();
    });
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, mark);
    } catch {}
    listeners.forEach((f) => f());
  };
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl bg-orange/10 px-2.5 py-1.5 text-[13px]">
      <span className="min-w-0 flex-1">{t("Plan: {name}", { name })}</span>
      {canLog ? <button type="button" disabled={pending} onClick={log} aria-label={t("Log {name}", { name })} className="shrink-0 px-1 font-semibold text-accent">{t("Log")}</button> : null}
      <button type="button" onClick={dismiss} aria-label={t("Hide for today")} className="shrink-0 rounded p-0.5 text-fg-muted"><X className="size-4" aria-hidden /></button>
    </div>
  );
}
