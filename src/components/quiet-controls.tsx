"use client";


import { useRouter } from "next/navigation";
import { Moon } from "lucide-react";
import { Button, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { endQuiet, startQuiet } from "@/lib/quiet-actions";
import { useSafeTransition } from "@/lib/use-safe";

function useRun() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const run = (f: () => Promise<{ error?: string; message?: string }>) =>
    start(async () => {
      const r = await f();
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      if (!r.error) router.refresh();
    });
  return { pending, run };
}

/** On Today while quiet mode is on: until when, what's paused, and a way back. */
export function QuietBanner({ until }: { until: string }) {
  const t = useT();
  const { pending, run } = useRun();
  return (
    <section className="flex items-start gap-3 rounded-[22px] bg-lilac p-4 text-ink" aria-label={t("Quiet mode")}>
      <Moon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{t("Quiet mode until {date}", { date: until })}</p>
        <p className="text-[13px] opacity-80">{t("Your streak and the weekly challenge are paused, and reminders are off except medicines. Rest well.")}</p>
      </div>
      <Button size="sm" variant="secondary" pending={pending} onClick={() => run(endQuiet)}>{t("End it")}</Button>
    </section>
  );
}

/** Start quiet mode: today plus a few days, or a week or two. */
export function QuietPicker({ active }: { active: { until: string } | null }) {
  const t = useT();
  const { pending, run } = useRun();
  const options = [[1, t("Just today")], [3, t("3 days")], [7, t("A week")], [14, t("Two weeks")]] as const;
  return (
    <div className="space-y-3">
      {active ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-lilac px-4 py-3 text-ink">
          <p className="text-[14px] font-semibold">{t("On until {date}", { date: active.until })}</p>
          <Button size="sm" variant="secondary" pending={pending} onClick={() => run(endQuiet)}>{t("End it")}</Button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {options.map(([n, label]) => (
          <button key={n} type="button" disabled={pending} onClick={() => run(() => startQuiet(n))} className={cx("pressable rounded-[18px] bg-surface px-4 py-3.5 text-left shadow-[0_0_0_1px_var(--border)]")}>
            <span className="block text-[15px] font-semibold">{label}</span>
            <span className="block text-[12px] text-fg-muted">{active ? t("Replace the current pause") : t("Starts now")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
