"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { moveLogTime } from "@/app/(app)/day-log-actions";
import { useSafeTransition } from "@/lib/use-safe";

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** "When?" on a logged entry: 30 minutes, 1 or 2 hours ago (today), or a time you pick. */
export function WhenButton({ kind, ids, date, at, today, label }: { kind: "food" | "water" | "dose" | "weight" | "workout"; ids: string[]; date: string; at: string | null; today: boolean; label: string }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(at ?? "");
  const [pending, start] = useSafeTransition();
  const save = (value: string) =>
    start(async () => {
      const r = await moveLogTime({ kind, ids, date, time: value });
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      if (!r.error) { setOpen(false); router.refresh(); }
    });
  if (!open) return <button type="button" onClick={() => setOpen(true)} aria-label={t("Change when: {x}", { x: label })} className="shrink-0 rounded-full px-2 py-1 text-[12px] font-medium text-accent hover:bg-surface-2">{t("When?")}</button>;
  return (
    <div className="mt-1.5 flex w-full flex-wrap items-center gap-1.5 pl-[4.5rem]">
      {today ? ([[30, "30 min ago"], [60, "1 h ago"], [120, "2 h ago"]] as const).map(([m, l]) => (
        <button key={m} type="button" disabled={pending} onClick={() => { const d = new Date(); d.setMinutes(d.getMinutes() - m); save(hhmm(d)); }} className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px]">{t(l)}</button>
      )) : null}
      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label={t("Time")} className="rounded-lg border border-border bg-surface px-2 py-0.5 text-[12px]" />
      <button type="button" disabled={pending || !time} onClick={() => save(time)} className="rounded-full bg-fg px-2.5 py-1 text-[12px] font-medium text-bg">{t("Set")}</button>
      <button type="button" onClick={() => setOpen(false)} className="px-1.5 text-[12px] text-fg-muted">{t("Cancel")}</button>
    </div>
  );
}
