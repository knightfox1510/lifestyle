"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { DAY_MODES, MODE_LABEL, type DayMode } from "@/modules/recomp/plan";
import { applyCheckin, deletePlan, dismissCheckin, endPlan, moveSession, setDayMode, tweakPlan, undoCheckin } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";


/** "Today is different": one tap changes today's targets and workout; tap again to undo. */
export function DayModePicker({ ownerId, date, mode, showPeriod }: { ownerId: string; date: string; mode: DayMode | null; showPeriod: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const pick = (m: DayMode) =>
    start(async () => {
      const r = await setDayMode(ownerId, date, mode === m ? null : m);
      if (r.error) toast(r.error, { tone: "error" });
      router.refresh();
    });
  return (
    <div role="group" aria-label={t("Today is different")} className="flex flex-wrap gap-1.5">
      {DAY_MODES.filter((m) => m !== "period" || showPeriod).map((m) => (
        <button key={m} type="button" disabled={pending} aria-pressed={mode === m} onClick={() => pick(m)} className={cx("min-h-9 rounded-full border px-3 text-[13px]", mode === m ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2")}>
          {t(MODE_LABEL[m])}
        </button>
      ))}
    </div>
  );
}

/** Change a number by hand (calories, protein, steps). */
export function TweakTargets({ ownerId, kcal, protein, steps, floor }: { ownerId: string; kcal: number; protein: number; steps: number; floor: number }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ kcal: String(kcal), protein: String(protein), steps: String(steps) });
  const [pending, start] = useSafeTransition();
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t("Adjust numbers")}</Button>;
  const save = () =>
    start(async () => {
      const r = await tweakPlan(ownerId, { kcal: Number(v.kcal), protein: Number(v.protein), steps: Number(v.steps) });
      toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
      if (!r.error) { setOpen(false); router.refresh(); }
    });
  return (
    <div className="space-y-2 rounded-2xl bg-surface-2/60 p-3">
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs font-medium">{t("Calories")}<Input type="number" inputMode="numeric" min={floor} step={50} value={v.kcal} onChange={(e) => setV({ ...v, kcal: e.target.value })} /></label>
        <label className="text-xs font-medium">{t("Protein (g)")}<Input type="number" inputMode="numeric" step={5} value={v.protein} onChange={(e) => setV({ ...v, protein: e.target.value })} /></label>
        <label className="text-xs font-medium">{t("Steps")}<Input type="number" inputMode="numeric" step={500} value={v.steps} onChange={(e) => setV({ ...v, steps: e.target.value })} /></label>
      </div>
      <p className="text-xs text-fg-muted">{t("Never below {n} kcal: the least that's safe for you.", { n: floor })}</p>
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={save}>{t("Save")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
      </div>
    </div>
  );
}

export function StopPlan({ ownerId }: { ownerId: string }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [sure, setSure] = useState(false);
  const [pending, start] = useSafeTransition();
  if (!sure) return <Button size="sm" variant="ghost" onClick={() => setSure(true)}>{t("Stop or delete")}</Button>;
  return (
    <div className="w-full space-y-2 rounded-2xl bg-surface-2/60 p-3 text-sm">
      <p>{t("Stop keeps the plan (you can start it again with Change plan). Delete removes it for good: its week, meals, check-ins and moves. Your food targets stay as they are either way.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await endPlan(ownerId); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); router.refresh(); })}>{t("Stop")}</Button>
        <Button size="sm" variant="danger" disabled={pending} onClick={() => start(async () => { const r = await deletePlan(ownerId); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); router.refresh(); })}>{t("Delete for good")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setSure(false)}>{t("Cancel")}</Button>
      </div>
    </div>
  );
}

/** Readiness is low: turn today's session into an easy day (a walk, yoga or mobility). */
export function TakeItEasy({ ownerId, date }: { ownerId: string; date: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  return (
    <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => { await setDayMode(ownerId, date, "easy"); router.refresh(); })}>
      {t("Take it easy today")}
    </Button>
  );
}

/** Move a day's session: swap it with another day this week (never a gym session onto a day the gym is closed). */
export function MoveSession({ ownerId, date, label, options }: { ownerId: string; date: string; label: string; options: { date: string; label: string; closed: boolean }[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [pending, start] = useSafeTransition();
  if (!open) return <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t("Move or swap")}</Button>;
  return (
    <div className="space-y-1.5">
      <p className="text-[12px] text-fg-muted">{t("Swap {what} with:", { what: label })}</p>
      <ul className="space-y-1">
        {options.map((o) => (
          <li key={o.date}>
            <button type="button" disabled={pending || o.closed} onClick={() => start(async () => { const r = await moveSession(ownerId, date, o.date); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) { setOpen(false); router.refresh(); } })} className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left text-[13px] disabled:opacity-50">
              <span className="truncate">{o.label}</span>
              {o.closed ? <span className="shrink-0 text-[12px] text-fg-muted">{t("gym closed")}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
    </div>
  );
}

/** "Back to normal" on today's different-day note. */
export function ClearDayMode({ ownerId, date }: { ownerId: string; date: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  return (
    <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => { await setDayMode(ownerId, date, null); router.refresh(); })}>
      {t("Back to normal")}
    </Button>
  );
}

/** The check-in's buttons: apply next week's change or keep the plan as it is; Undo once applied. */
export function CheckinButtons({ ownerId, week, hasChange, applied }: { ownerId: string; week: number; hasChange: boolean; applied: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const run = (f: () => Promise<{ error?: string; message?: string }>) =>
    start(async () => {
      const r = await f();
      if (r.error) toast(r.error, { tone: "error" });
      else if (r.message) toast(r.message);
      router.refresh();
    });
  // On the dark check-in card: a mint main button and a light outline one, both easy to see.
  const main = "inline-flex min-h-10 items-center rounded-full bg-[#5FC4A5] px-4 text-[14px] font-semibold text-[#14120F] disabled:opacity-60";
  const quiet = "inline-flex min-h-10 items-center rounded-full border border-white/30 px-4 text-[14px] text-cream disabled:opacity-60";
  if (applied) return <button type="button" className={quiet} disabled={pending} onClick={() => run(() => undoCheckin(ownerId, week))}>{t("Undo")}</button>;
  return (
    <div className="flex flex-wrap gap-2">
      {hasChange ? <button type="button" className={main} disabled={pending} onClick={() => run(() => applyCheckin(ownerId))}>{t("Apply next week")}</button> : null}
      <button type="button" className={hasChange ? quiet : main} disabled={pending} onClick={() => run(() => dismissCheckin(ownerId))}>{hasChange ? t("Keep as it is") : t("Got it")}</button>
    </div>
  );
}
