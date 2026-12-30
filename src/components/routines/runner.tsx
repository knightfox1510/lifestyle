"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, Pause, Play, X } from "lucide-react";
import { Button, Input, Skeleton, Textarea, cx } from "@/components/ui";
import { haptic, useToast } from "@/components/toaster";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";
import { nextStep, type Step } from "@/modules/routines";
import { markStep } from "@/app/(app)/routines/actions";
import { logWater } from "@/lib/water-actions";
import { getQuickLogData } from "@/lib/quick-actions";
import { toggleSupplement } from "@/app/(app)/supplements/actions";
import { logBodyMetric } from "@/app/(app)/body/actions";
import { toggleHabit } from "@/app/(app)/habits/actions";
import { setDayNote } from "@/app/(app)/close/actions";
import { CheckinForm } from "@/app/(app)/checkin/checkin-form";
import type { Routine } from "@/lib/routines";
import { useSafeTransition } from "@/lib/use-safe";

type Res = { error?: string; message?: string };

/** "Start": the routine full-screen, one step at a time. Each step logs into its own feature. */
export function RoutineRunner({ routine, ownerId, label, className }: { routine: Routine; ownerId: string; label?: string; className?: string }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string[]>(routine.done);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [pending, start] = useSafeTransition();
  const date = new Date().toLocaleDateString("en-CA");
  const step = nextStep(routine.steps, [...done, ...skipped]);
  const finished = open && !step;

  const complete = (s: Step, log?: () => Promise<Res>) =>
    start(async () => {
      const r: Res = log ? await log().catch(() => ({ error: t("That didn't work. Check your connection and try again.") })) : {};
      if (r.error) return void toast(r.error, { tone: "error" });
      const m = await markStep(routine.id, date, s.key, true);
      if (m.error) return void toast(m.error, { tone: "error" });
      haptic(12);
      setDone((d) => [...d, s.key]);
    });

  useEffect(() => {
    if (!finished) return;
    haptic([20, 60, 20, 60, 40]);
    const id = setTimeout(() => { setOpen(false); router.refresh(); }, 2600);
    return () => clearTimeout(id);
  }, [finished, router]);

  const idx = step ? routine.steps.findIndex((s) => s.key === step.key) : routine.steps.length;
  return (
    <>
      <Button className={className} onClick={() => { setSkipped([]); setOpen(true); }}>{label ?? (done.length ? t("Continue") : t("Start"))}</Button>
      {open
        ? createPortal(
            <div role="dialog" aria-modal="true" aria-label={routine.name} className="fixed inset-0 z-[70] flex flex-col bg-bg px-5 pb-8 pt-4">
              {finished ? <Confetti seed={`routine${routine.id}${date}`} /> : null}
              <div className="flex items-center gap-3">
                <span className="text-[24px]" aria-hidden>{routine.emoji ?? "✨"}</span>
                <p className="flex-1 text-[15px] font-semibold">{routine.name}</p>
                <button type="button" onClick={() => { setOpen(false); router.refresh(); }} aria-label={t("Close")} className="grid size-10 place-items-center rounded-full bg-surface-2"><X className="size-5" aria-hidden /></button>
              </div>
              <div className="mt-3 flex gap-1.5" aria-hidden>
                {routine.steps.map((s, i) => <span key={s.key} className={cx("h-1.5 flex-1 rounded-full transition-colors", done.includes(s.key) ? "bg-green" : i === idx ? "bg-ink" : "bg-surface-2")} />)}
              </div>
              <div key={step?.key ?? "done"} className="flex flex-1 flex-col justify-center [animation:rise-in_.35s_ease-out_both]">
                {step ? (
                  <>
                    <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{t("Step {n} of {m}", { n: idx + 1, m: routine.steps.length })}</p>
                    <h2 className="font-display mt-2 text-[34px] leading-tight">{step.label}</h2>
                    <div className="mt-6"><StepBody step={step} ownerId={ownerId} date={date} pending={pending} complete={complete} /></div>
                  </>
                ) : (
                  <div className="text-center">
                    <span className="mx-auto grid size-20 place-items-center rounded-full bg-green text-cream [animation:pop_.6s_cubic-bezier(.3,1.5,.5,1)_both]"><Check className="size-10" aria-hidden /></span>
                    <p className="font-display mt-5 text-[32px]">{t("{name} done", { name: routine.name })}<span className="text-orange">.</span></p>
                    {skipped.length ? <p className="mt-1 text-[14px] text-fg-muted">{t("{n} skipped", { n: skipped.length })}</p> : null}
                  </div>
                )}
              </div>
              {step ? (
                <button type="button" onClick={() => setSkipped((s) => [...s, step.key])} className="mx-auto text-[14px] text-fg-muted underline">{t("Skip this one")}</button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function StepBody({ step, ownerId, date, pending, complete }: { step: Step; ownerId: string; date: string; pending: boolean; complete: (s: Step, log?: () => Promise<Res>) => void }) {
  const t = useT();
  switch (step.kind) {
    case "water":
      return <Button className="w-full !h-14 text-[17px]" pending={pending} onClick={() => complete(step, () => logWater(step.ml ?? 250))}>💧 {t("Log {ml} ml", { ml: step.ml ?? 250 })}</Button>;
    case "supplements":
      return <Supplements step={step} ownerId={ownerId} date={date} pending={pending} complete={complete} />;
    case "weight":
      return <Weight step={step} ownerId={ownerId} pending={pending} complete={complete} />;
    case "timer":
      return <Timer step={step} pending={pending} complete={complete} />;
    case "habit":
      return <Button className="w-full !h-14 text-[17px]" pending={pending} onClick={() => complete(step, step.habitId ? () => toggleHabit(step.habitId!, ownerId, date, true) : undefined)}>{t("Done")}</Button>;
    case "note":
      return <Note step={step} date={date} pending={pending} complete={complete} />;
    case "checkin":
      return <Checkin step={step} ownerId={ownerId} date={date} complete={complete} />;
    default:
      return <Button className="w-full !h-14 text-[17px]" pending={pending} onClick={() => complete(step)}>{t("Done")}</Button>;
  }
}

function Supplements({ step, ownerId, date, pending, complete }: { step: Step; ownerId: string; date: string; pending: boolean; complete: (s: Step, log?: () => Promise<Res>) => void }) {
  const t = useT();
  const [due, setDue] = useState<{ supplementId: string; name: string; dose: string | null }[] | null>(null);
  useEffect(() => { getQuickLogData().then((d) => setDue(d.dueSupplements ?? [])).catch(() => setDue([])); }, []);
  if (!due) return <Skeleton className="h-14" />;
  if (!due.length) return <><p className="mb-3 text-[15px] text-fg-muted">✓ {t("Nothing due right now.")}</p><Button className="w-full !h-14" onClick={() => complete(step)}>{t("Next")}</Button></>;
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5">{due.map((x) => <li key={x.supplementId} className="rounded-2xl bg-surface px-4 py-3 text-[16px] shadow-[0_0_0_1px_var(--border)]">💊 {x.name} <span className="text-fg-muted">{x.dose ?? ""}</span></li>)}</ul>
      <Button className="w-full !h-14 text-[17px]" pending={pending} onClick={() => complete(step, async () => {
        for (const x of due) { const r = await toggleSupplement(x.supplementId, ownerId, date, true); if (r.error) return r; }
        return {};
      })}>{t("Took them all")}</Button>
    </div>
  );
}

function Weight({ step, ownerId, pending, complete }: { step: Step; ownerId: string; pending: boolean; complete: (s: Step, log?: () => Promise<Res>) => void }) {
  const t = useT();
  const [kg, setKg] = useState("");
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(); f.set("ownerId", ownerId); f.set("weight_kg", kg); complete(step, () => logBodyMetric(null, f)); }}>
      <Input autoFocus type="number" step="0.1" min={20} max={350} inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="kg" aria-label={t("Weight in kg")} className="!h-14 flex-1 text-[20px]" />
      <Button type="submit" className="!h-14" pending={pending} disabled={!kg}>{t("Log")}</Button>
    </form>
  );
}

function Timer({ step, pending, complete }: { step: Step; pending: boolean; complete: (s: Step) => void }) {
  const t = useT();
  const total = (step.minutes ?? 5) * 60;
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  const fired = useRef(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (left === 0 && !fired.current) { fired.current = true; haptic([40, 80, 40]); complete(step); }
  }, [left, step, complete]);
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative grid place-items-center">
        <svg width="180" height="180" className="-rotate-90" aria-hidden><circle cx="90" cy="90" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="12" /><circle cx="90" cy="90" r={r} fill="none" stroke="var(--green)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${((total - left) / total) * c} ${c}`} style={{ transition: "stroke-dasharray 1s linear" }} /></svg>
        <p className="font-display absolute text-[40px] tabular-nums" aria-live="polite">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
      </div>
      <div className="flex w-full gap-2">
        <Button className="!h-14 flex-1" variant={running ? "secondary" : "primary"} onClick={() => setRunning(!running)}>{running ? <><Pause className="size-5" aria-hidden /> {t("Pause")}</> : <><Play className="size-5" aria-hidden /> {left < total ? t("Resume") : t("Start timer")}</>}</Button>
        <Button className="!h-14" variant="ghost" pending={pending} onClick={() => { fired.current = true; complete(step); }}>{t("Done")}</Button>
      </div>
    </div>
  );
}

function Note({ step, date, pending, complete }: { step: Step; date: string; pending: boolean; complete: (s: Step, log?: () => Promise<Res>) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  return (
    <div className="space-y-3">
      <Textarea autoFocus rows={3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Travelled, slept badly, great day…")} aria-label={step.label} />
      <Button className="w-full !h-14" pending={pending} disabled={!text.trim()} onClick={() => complete(step, () => setDayNote(date, text.trim()))}>{t("Save note")}</Button>
    </div>
  );
}

function Checkin({ step, ownerId, date, complete }: { step: Step; ownerId: string; date: string; complete: (s: Step) => void }) {
  const t = useT();
  const [data, setData] = useState<Awaited<ReturnType<typeof getQuickLogData>> | null>(null);
  useEffect(() => { getQuickLogData().then(setData).catch(() => {}); }, []);
  if (!data) return <Skeleton className="h-40" />;
  return (
    <div className="space-y-3">
      <CheckinForm ownerId={ownerId} date={date} checkin={data.checkin} compact canWrite />
      <Button className="w-full" variant="secondary" onClick={() => complete(step)}>{t("Next")}</Button>
    </div>
  );
}
