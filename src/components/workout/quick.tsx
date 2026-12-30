"use client";


import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { Button } from "@/components/ui";
import { doToday, quickDone } from "@/app/(app)/body/workout/actions";
import type { PlanDay } from "@/modules/recomp/plan";
import { useSafeTransition } from "@/lib/use-safe";

/** A walk or class day, done in one tap. */
export function QuickDone({ ownerId, date, day }: { ownerId: string; date: string; day: PlanDay }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const walk = day.kind === "walk";
  const kind = walk ? "walk" : day.activity === "yoga" ? "yoga" : "sport";
  const log = (minutes: number) => start(async () => {
    const r = await quickDone({ ownerId, date, kind, title: day.title, minutes });
    toast(t(r.error ?? r.message ?? "Done. Nice."), r.error ? { tone: "error" } : undefined);
    router.refresh();
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {walk ? <span className="text-[12px] text-fg-muted">{t("Mark walked")}</span> : null}
      {(walk ? [20, 30, 45] : [day.minutes || 45]).map((m) => <Button key={m} size="sm" variant="secondary" disabled={pending} onClick={() => log(m)}>{walk ? t("{n} min", { n: m }) : t("Done")}</Button>)}
    </div>
  );
}

/** A gym day that was missed this week: do it today instead. */
export function DoToday({ ownerId, from, label }: { ownerId: string; from: string; label: string }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-yellow/25 px-3.5 py-3 text-[13px]">
      <span>{t("Missed: {x}", { x: label })}</span>
      <Button size="sm" disabled={pending} onClick={() => start(async () => { const r = await doToday(ownerId, from); toast(t(r.error ?? r.message ?? "Moved to today."), r.error ? { tone: "error" } : undefined); router.refresh(); })}>{t("Do it today")}</Button>
    </div>
  );
}
