"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import { changeDay } from "@/app/(app)/body/workout/actions";
import { useSafeTransition } from "@/lib/use-safe";

type Choice = Parameters<typeof changeDay>[2];
const SESSIONS = [["full", "Full body"], ["upper", "Upper body"], ["lower", "Lower body"], ["push", "Push"], ["pull", "Pull"], ["legs", "Legs"]] as const;

/** "What are you doing today?": another session, another day's, your own, cardio, a walk or rest. */
export function ChangeDay({ ownerId, date, isToday, days, changed }: { ownerId: string; date: string; isToday: boolean; days: { dow: number; label: string }[]; changed: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<"session" | "day" | null>(null);
  const [pending, start] = useSafeTransition();
  const pick = (choice: Choice) => start(async () => {
    try {
      const r = await changeDay(ownerId, date, choice);
      toast(t(r.error ?? r.message ?? "Saved."), r.error ? { tone: "error" } : undefined);
      if (r.error) return;
      // Swaps and skips belonged to the old session; what you added yourself and typed comes along.
      try {
        const key = `hearth:workout:${ownerId}:${date}`;
        const saved = JSON.parse(localStorage.getItem(key) ?? "null");
        if (saved) localStorage.setItem(key, JSON.stringify({ extra: saved.extra, values: saved.values, started: saved.started, away: saved.away }));
      } catch { /* private mode */ }
      setOpen(false);
      setList(null);
      router.refresh();
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  const row = (icon: string, title: string, sub: string, click: () => void, expanded?: boolean) => (
    <button type="button" disabled={pending} onClick={click} aria-expanded={expanded} className={cx("flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left shadow-[0_0_0_1px_var(--border)]", expanded && "!shadow-[0_0_0_1.5px_var(--accent)]")}>
      <span aria-hidden className="text-xl">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{title}</span>{sub ? <span className="block text-[12px] text-fg-muted">{sub}</span> : null}</span>
    </button>
  );
  const chips = (items: { key: string; label: string; choice: Choice }[]) => (
    <div className="flex flex-wrap gap-2 pl-1">{items.map((i) => <button key={i.key} type="button" disabled={pending} onClick={() => pick(i.choice)} className="rounded-full bg-surface-2 px-3.5 py-2 text-[13px] font-medium">{i.label}</button>)}</div>
  );
  return (
    <>
      <button type="button" aria-label={t("Change this day")} onClick={() => setOpen(true)} className="rounded-full bg-fg px-3 py-1.5 text-[13px] font-semibold text-bg">{t("Change")}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={isToday ? t("What are you doing today?") : t("What did you do that day?")}>
        <div className="space-y-2">
          <p className="text-[12.5px] text-fg-muted">{t("Only this day changes. Your week stays as it is.")}</p>
          {row("✍️", t("Build my own"), t("Start empty and add exercises as you go"), () => pick({ type: "own" }))}
          {row("🏋️", t("Another session"), t("Full, upper, lower, push, pull or legs"), () => setList(list === "session" ? null : "session"), list === "session")}
          {list === "session" ? chips(SESSIONS.map(([id, label]) => ({ key: id, label: t(label), choice: { type: "session", session: id } }))) : null}
          {days.length ? row("📅", t("Another day's workout"), t("From your week"), () => setList(list === "day" ? null : "day"), list === "day") : null}
          {list === "day" ? chips(days.map((d) => ({ key: String(d.dow), label: d.label, choice: { type: "day", dow: d.dow } }))) : null}
          {row("🔥", t("Cardio routine only"), t("Your saved circuits"), () => pick({ type: "cardio" }))}
          {row("🚶", t("Walk"), "", () => pick({ type: "walk" }))}
          {row("🛌", t("Rest"), "", () => pick({ type: "rest" }))}
          {changed ? <button type="button" disabled={pending} onClick={() => pick({ type: "plan" })} className="w-full py-2 text-[13px] underline">{t("Back to the plan")}</button> : null}
        </div>
      </Sheet>
    </>
  );
}
