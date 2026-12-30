"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { Button, Input, cx } from "@/components/ui";
import { Stepper } from "./stepper";
import { deleteRoutine, saveRoutine } from "@/app/(app)/body/plan/program-actions";
import { CARDIO_MOVES, LIMITS, clockText, totalSeconds, type Move, type Routine } from "@/modules/fitness/circuit";
import { useSafeTransition } from "@/lib/use-safe";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const within = (n: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, n));
/** 5-second steps up to a minute, then 15. */
const stepped = (s: number, dir: 1 | -1) => s + dir * (s + dir > 60 ? 15 : 5);

export function RoutineEditor({ routine, days, isNew }: { routine: Routine; days: number[]; isNew: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, run] = useSafeTransition();
  const [r, setR] = useState(routine);
  const [on, setOn] = useState(days);
  const [own, setOwn] = useState("");
  const [timing, setTiming] = useState<number | null>(null);
  const set = (patch: Partial<Routine>) => setR((x) => ({ ...x, ...patch }));
  const moves = (next: Move[]) => { set({ moves: next }); setTiming(null); };
  const add = (name: string) => { if (name.trim() && r.moves.length < LIMITS.moves) moves([...r.moves, { name: name.trim().slice(0, 60) }]); setOwn(""); };
  const shift = (at: number, by: number) => { const next = [...r.moves]; const [x] = next.splice(at, 1); next.splice(at + by, 0, x); moves(next); };
  const icon = "grid size-9 place-items-center rounded-full text-fg-muted disabled:opacity-30";
  const row = (label: string, key: "work" | "rest" | "roundRest") => (
    <div className="flex items-center justify-between gap-2"><span className="text-[14px] font-medium">{label}</span><Stepper label={label} value={clockText(r[key])} onLess={() => set({ [key]: within(stepped(r[key], -1), LIMITS[key]) })} onMore={() => set({ [key]: within(stepped(r[key], 1), LIMITS[key]) })} /></div>
  );
  const done = (fn: () => Promise<{ error?: string; message?: string }>) => run(async () => {
    try {
      const res = await fn();
      toast(t(res.error ?? res.message ?? "Saved."), res.error ? { tone: "error" } : undefined);
      if (!res.error) { router.push("/body/plan/edit" + (on.length ? `?day=${on[0]}` : "")); router.refresh(); }
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });

  return (
    <div className="space-y-3">
      <Input aria-label={t("Routine name")} value={r.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
      <p className="px-1 text-[13px] text-fg-muted">{clockText(totalSeconds(r))} · {t("{n} moves", { n: r.moves.length })} · {t("{n} rounds", { n: r.rounds })}</p>
      <section className="space-y-2 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]">
        {row(t("Work, every move"), "work")}
        {row(t("Rest between moves"), "rest")}
        {row(t("Rest between rounds"), "roundRest")}
        <div className="flex items-center justify-between gap-2"><span className="text-[14px] font-medium">{t("Rounds")}</span><Stepper label={t("Rounds")} value={String(r.rounds)} onLess={() => set({ rounds: within(r.rounds - 1, LIMITS.rounds) })} onMore={() => set({ rounds: within(r.rounds + 1, LIMITS.rounds) })} /></div>
      </section>

      <ol className="space-y-1.5">
        {r.moves.map((m, i) => (
          <li key={i} className="rounded-2xl bg-surface p-2 pl-3 shadow-[0_0_0_1px_var(--border)]">
            <div className="flex items-center gap-1">
              <b className="min-w-0 flex-1 text-[14.5px]">{m.name}</b>
              <button type="button" onClick={() => setTiming(timing === i ? null : i)} aria-expanded={timing === i} aria-label={t("Time for {x}", { x: m.name })} className={cx("rounded-full px-2.5 py-1.5 text-[13px] tabular-nums", m.work ? "bg-yellow/40 font-semibold" : "bg-surface-2")}>{clockText(m.work ?? r.work)}</button>
              <button type="button" className={icon} disabled={i === 0} onClick={() => shift(i, -1)} aria-label={t("Move {x} up", { x: m.name })}><ArrowUp className="size-4" aria-hidden /></button>
              <button type="button" className={icon} disabled={i === r.moves.length - 1} onClick={() => shift(i, 1)} aria-label={t("Move {x} down", { x: m.name })}><ArrowDown className="size-4" aria-hidden /></button>
              <button type="button" className={icon} onClick={() => moves(r.moves.filter((_, k) => k !== i))} aria-label={t("Remove {x}", { x: m.name })}><X className="size-4" aria-hidden /></button>
            </div>
            {timing === i ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Stepper label={t("Time for {x}", { x: m.name })} value={clockText(m.work ?? r.work)} onLess={() => set({ moves: r.moves.map((x, k) => (k === i ? { ...x, work: within(stepped(x.work ?? r.work, -1), LIMITS.work) } : x)) })} onMore={() => set({ moves: r.moves.map((x, k) => (k === i ? { ...x, work: within(stepped(x.work ?? r.work, 1), LIMITS.work) } : x)) })} />
                {m.work ? <button type="button" className="text-[12.5px] underline" onClick={() => moves(r.moves.map((x, k) => (k === i ? { name: x.name } : x)))}>{t("Same as the others")}</button> : null}
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      <section className="space-y-2 rounded-[18px] border border-dashed border-border p-3">
        <div className="flex flex-wrap gap-2">
          {CARDIO_MOVES.filter((n) => !r.moves.some((m) => m.name === n)).map((n) => <button key={n} type="button" onClick={() => add(n)} className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">+ {n}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(own); }}>
          <Input aria-label={t("Your own move")} placeholder={t("Your own move")} value={own} maxLength={60} onChange={(e) => setOwn(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!own.trim()}>{t("Add")}</Button>
        </form>
      </section>

      <div className="space-y-1.5 px-1">
        <p className="text-[13px] font-semibold">{t("On these days")}</p>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((name, i) => <button key={name} type="button" aria-pressed={on.includes(i)} onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i].sort())} className={cx("rounded-full px-3 py-1.5 text-[13px]", on.includes(i) ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>{t(name)}</button>)}
        </div>
        <p className="text-[12px] text-fg-muted">{t("Or leave all off and start it whenever you like from the workout screen.")}</p>
      </div>

      <Button className="w-full" disabled={pending || !r.name.trim() || !r.moves.length} onClick={() => done(() => saveRoutine(r, on))}>{t("Save routine")}</Button>
      {!isNew ? <Button variant="ghost" className="w-full" disabled={pending} onClick={() => { if (window.confirm(t("Delete {x}?", { x: routine.name }))) done(() => deleteRoutine(routine.id)); }}>{t("Delete routine")}</Button> : null}
      <Link href="/body/plan/edit" className="block text-center text-sm text-fg-muted underline">{t("Cancel")}</Link>
    </div>
  );
}
