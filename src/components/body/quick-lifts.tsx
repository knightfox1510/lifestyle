"use client";


import { useRouter } from "next/navigation";
import { Repeat, Plus } from "lucide-react";
import { addSetLike, repeatSession } from "@/app/(app)/body/strength-actions";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { buttonClass, cx } from "@/components/ui";
import { celebrateRecord } from "@/components/body/record-moment";
import { useSafeTransition } from "@/lib/use-safe";

export type PastSession = { date: string; label: string; summary: string; sets: number };

/** "Do it again": log a whole earlier session for today in one tap. */
export function RepeatSessions({ ownerId, today, sessions }: { ownerId: string; today: string; sessions: PastSession[] }) {
  const t = useT();
  const { toast } = useToast();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  if (!sessions.length) return null;
  return (
    <ul className="space-y-2">
      {sessions.map((s) => (
        <li key={s.date} className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2.5 shadow-[0_0_0_1px_var(--border)]">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">{s.label} <span className="font-normal text-fg-muted">· {t("{n} sets", { n: s.sets })}</span></p>
            <p className="truncate text-[12px] text-fg-muted">{s.summary}</p>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => { const r = await repeatSession(ownerId, s.date, today); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" as const } : { kind: "workout" as const }); router.refresh(); })}
            className={cx(buttonClass("sun", "sm"), "shrink-0")}
          >
            <Repeat className="size-4" aria-hidden /> {t("Do again")}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Small buttons on a logged set: one more like it, or one more with 2.5 kg added. */
export function SetAgain({ setId, today, hasWeight }: { setId: string; today: string; hasWeight: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const go = (add: number) => start(async () => { const r = await addSetLike(setId, today, add); celebrateRecord(r.record); if (!r.record) toast(r.error ?? r.message ?? "", r.error ? { tone: "error" as const } : { kind: "workout" as const }); router.refresh(); });
  return (
    <span className="flex items-center gap-1">
      <button type="button" disabled={pending} onClick={() => go(0)} aria-label={t("One more set like this")} className="pressable grid h-7 place-items-center rounded-full bg-surface-2 px-2 text-[12px] font-semibold"><Plus className="size-3.5" aria-hidden /></button>
      {hasWeight ? <button type="button" disabled={pending} onClick={() => go(2.5)} aria-label={t("One more set, 2.5 kg heavier")} className="pressable grid h-7 place-items-center rounded-full bg-surface-2 px-2 text-[12px] font-semibold">+2.5</button> : null}
    </span>
  );
}
