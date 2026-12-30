"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Minus, Plus } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { Skeleton, cx } from "@/components/ui";
import { addWorkout, getAddWorkout } from "@/app/(app)/fitness/log-actions";
import { Timer, flushRuns, queueRun } from "@/components/workout/circuits";
import { TreadmillEditor, ready } from "@/components/workout/treadmill-editor";
import { treadmillMinutes, type Segment } from "@/modules/fitness/treadmill";
import { KIND_META } from "@/modules/fitness/meta";
import { totalSeconds, type Routine } from "@/modules/fitness/circuit";
import type { QuickKind } from "@/modules/fitness/workout";
import { addDays, shortDate, shortDay } from "@/lib/dates";
import { useSafeTransition } from "@/lib/use-safe";

const KINDS = ["walk", "run", "cycle", "swim", "yoga", "sport", "dance", "other"] as const satisfies readonly QuickKind[];
const chip = (on: boolean) => cx("pressable rounded-full px-3.5 py-2 text-[14px] font-medium", on ? "bg-ink text-cream" : "bg-surface shadow-[0_0_0_1px_var(--border)]");
const box = "flex items-center gap-2 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]";
const go = "shrink-0 rounded-xl bg-accent px-4 py-2 text-[13px] font-bold text-accent-fg disabled:opacity-60";
const head = "px-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-fg-muted";

type Data = Awaited<ReturnType<typeof getAddWorkout>>;

/** Every way to log a workout, on one screen: your routines, the planned session, anything else, or weights. */
export function AddWorkout({ done, onLift }: { done: (message: string) => void; /** Show the exercise library here; without it, a link to it. */ onLift?: () => void }) {
  const t = useT();
  const { toast } = useToast();
  const [date, setDate] = useState<string | null>(null);
  const [data, setData] = useState<Data | undefined>(undefined);
  const [other, setOther] = useState(false);
  const [kind, setKind] = useState<QuickKind | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [time, setTime] = useState("");
  const [parts, setParts] = useState<Segment[] | null>(null);
  const [running, setRunning] = useState<{ routine: Routine; sound: AudioContext | null } | null>(null);
  const [pending, start] = useSafeTransition();

  const load = useCallback((on: string | null) => getAddWorkout(on ?? undefined).then(setData).catch(() => setData(null)), []);
  useEffect(() => { void load(date); }, [date, load]);

  if (data === undefined) return <Skeleton className="h-64" />;
  if (!data) return <p className="text-sm text-fg-muted">{t("Couldn't load. Check your connection and try again.")}</p>;
  const on = date ?? data.today;
  const yesterday = addDays(data.today, -1);
  const stale = data.date !== on;

  const add = (k: QuickKind, title: string, mins: number) => start(async () => {
    try {
      const r = await addWorkout({ ownerId: data.ownerId, date: on, kind: k, title, minutes: mins, time: time || null });
      if (r.error) return void toast(t(r.error), { tone: "error" });
      done(t("{what}, {n} min logged", { what: t(title), n: mins }));
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  const addTreadmill = (list: Segment[]) => start(async () => {
    try {
      const r = await addWorkout({ ownerId: data.ownerId, date: on, kind: "walk", title: "Treadmill", minutes: 1, time: time || null, treadmill: list });
      if (r.error) return void toast(t(r.error), { tone: "error" });
      done(t("{what}, {n} min logged", { what: t("Treadmill"), n: treadmillMinutes(list) }));
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  const routineDone = (routine: Routine, mins: number) => start(async () => {
    queueRun({ ownerId: data.ownerId, date: on, title: routine.name, minutes: mins, routineId: routine.id });
    const r = await flushRuns();
    if (r.error) return void toast(t(r.error), { tone: "error" });
    done(r.left ? t("Saved on this phone. It sends when you're back online.") : t("{what}, {n} min logged", { what: routine.name, n: mins }));
  });
  const play = (routine: Routine) => {
    let sound: AudioContext | null = null;
    try { sound = new AudioContext(); } catch { /* no sound on this phone */ }
    setRunning({ routine, sound });
  };
  const p = data.planned;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Which day?")}>
        <button type="button" aria-pressed={!other && on === data.today} onClick={() => { setOther(false); setDate(null); }} className={chip(!other && on === data.today)}>{t("Today")}</button>
        <button type="button" aria-pressed={!other && on === yesterday} onClick={() => { setOther(false); setDate(yesterday); }} className={chip(!other && on === yesterday)}>{t("Yesterday")}</button>
        <button type="button" aria-pressed={other} onClick={() => setOther(true)} className={chip(other)}>{t("Other day")}</button>
        {other ? <input type="date" aria-label={t("Date")} max={data.today} min={addDays(data.today, -60)} value={on} onChange={(e) => e.target.value && setDate(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2 text-[14px]" /> : null}
      </div>

      {parts ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[22px]">🏃 {t("Treadmill")}</p>
            <button type="button" onClick={() => setParts(null)} className="text-[13px] underline">{t("Change")}</button>
          </div>
          <TreadmillEditor value={parts} onChange={setParts} />
          <label className="flex items-center gap-2 text-[13px] text-fg-muted">{t("Started at (optional)")}<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2 text-[14px] text-fg" /></label>
          <button type="button" disabled={pending} onClick={() => addTreadmill(parts.map(ready))} className={cx(go, "w-full py-3 text-[15px]")}>{on === data.today ? t("Add to today") : t("Add to {day}", { day: `${shortDay(on)} ${shortDate(on)}` })}</button>
          <p className="text-[12px] text-fg-muted">{t("Calories are an estimate from speed, incline and your weight.")}</p>
        </div>
      ) : kind ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[22px]">{KIND_META[kind].icon} {t(KIND_META[kind].label)}</p>
            <button type="button" onClick={() => setKind(null)} className="text-[13px] underline">{t("Change")}</button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Minutes")}>
            {[10, 20, 30, 45, 60].map((m) => <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={chip(minutes === m)}>{m}</button>)}
            <span className="flex items-center gap-2 rounded-full bg-surface-2 px-2 py-1 text-[14px] font-semibold">
              <button type="button" aria-label={t("5 minutes less")} onClick={() => setMinutes(Math.max(5, minutes - 5))} className="grid size-7 place-items-center rounded-full"><Minus className="size-4" aria-hidden /></button>
              <span className="tabular-nums">{t("{n} min", { n: minutes })}</span>
              <button type="button" aria-label={t("5 minutes more")} onClick={() => setMinutes(Math.min(600, minutes + 5))} className="grid size-7 place-items-center rounded-full"><Plus className="size-4" aria-hidden /></button>
            </span>
          </div>
          <label className="flex items-center gap-2 text-[13px] text-fg-muted">{t("Started at (optional)")}<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-xl border border-border bg-bg px-3 py-2 text-[14px] text-fg" /></label>
          <button type="button" disabled={pending} onClick={() => add(kind, KIND_META[kind].label, minutes)} className={cx(go, "w-full py-3 text-[15px]")}>{on === data.today ? t("Add to today") : t("Add to {day}", { day: `${shortDay(on)} ${shortDate(on)}` })}</button>
        </div>
      ) : (
        <>
          <p className={head}>{t("Your routines")}</p>
          {data.routines.map((r) => (
            <div key={r.id} className={box}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{r.name}</span>
                <span className="block text-[12px] text-fg-muted">{t("{n} min", { n: Math.max(1, Math.round(totalSeconds(r) / 60)) })} · {t("{n} moves", { n: r.moves.length })}</span>
              </span>
              {on === data.today ? <button type="button" onClick={() => play(r)} aria-label={t("Start {x}", { x: r.name })} className="shrink-0 rounded-xl bg-surface-2 px-3 py-2 text-[13px] font-semibold">▶ {t("Start")}</button> : null}
              <button type="button" disabled={pending || stale} onClick={() => routineDone(r, Math.max(1, Math.round(totalSeconds(r) / 60)))} aria-label={t("Mark {x} done", { x: r.name })} className={go}>{t("Done")}</button>
            </div>
          ))}
          {p && !stale ? (
            <>
              <p className={head}>{t("Planned that day")}</p>
              <div className={box}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{t(p.title)}</span>
                  <span className="block text-[12px] text-fg-muted">{p.done ? `✓ ${t("Done")}` : t("{n} min", { n: p.minutes })}</span>
                </span>
                {p.kind === "strength" ? (
                  <Link href={`/my-body/workout?date=${on}`} className={go}>{t("Open")}</Link>
                ) : p.done ? null : (
                  <button type="button" disabled={pending} onClick={() => add(p.kind === "walk" ? "walk" : p.activity === "yoga" ? "yoga" : "sport", p.title, p.minutes || 45)} aria-label={t("Mark {x} done", { x: t(p.title) })} className={go}>{t("Done")}</button>
                )}
              </div>
            </>
          ) : null}
          <p className={head}>{t("Something else")}</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={stale} onClick={() => { setParts(data.treadmill ?? [{ minutes: 20, speed: 5, incline: 0 }]); setTime(""); }} className={chip(false)}>🏃 {t("Treadmill")}</button>
            {KINDS.map((k) => <button key={k} type="button" onClick={() => { setKind(k); setTime(""); }} className={chip(false)}>{KIND_META[k].icon} {t(KIND_META[k].label)}</button>)}
          </div>
          {onLift && on === data.today ? (
            <button type="button" onClick={onLift} className={cx(box, "w-full text-left")}><LiftLabel /></button>
          ) : (
            <Link href={on === data.today ? "/fitness/strength" : `/my-body/workout?date=${on}`} className={box}><LiftLabel /></Link>
          )}
        </>
      )}
      {running ? <Timer routine={running.routine} sound={running.sound} onClose={() => setRunning(null)} onSave={(mins) => routineDone(running.routine, mins)} /> : null}
    </div>
  );
}

function LiftLabel() {
  const t = useT();
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{t("Lifted weights?")}</span>
        <span className="block text-[12px] text-fg-muted">{t("Pick exercises and log sets")}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
    </>
  );
}
