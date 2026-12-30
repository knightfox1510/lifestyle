"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { Volume2, VolumeX, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { useAwake } from "@/components/use-awake";
import { cx } from "@/components/ui";
import { logCircuit } from "@/app/(app)/body/workout/actions";
import { deleteWorkout } from "@/app/(app)/fitness/actions";
import { clockText, positionAt, startOf, timeline, totalSeconds, type Routine } from "@/modules/fitness/circuit";
import { useSafeTransition } from "@/lib/use-safe";

const PENDING = "hearth:circuit-pending";
const MUTED = "hearth:circuit-muted";
type Run = { runId: string; ownerId: string; date: string; title: string; minutes: number; routineId?: string };
const pending = (): Run[] => { try { return JSON.parse(localStorage.getItem(PENDING) ?? "[]") as Run[]; } catch { return []; } };
const keep = (list: Run[]) => { try { localStorage.setItem(PENDING, JSON.stringify(list)); } catch { /* full or private mode */ } };

/** Put a finished routine on the phone's queue; flushRuns sends it. */
export const queueRun = (run: Omit<Run, "runId">) => keep([...pending(), { ...run, runId: crypto.randomUUID() }]);

/** Send what's waiting. Anything that can't be sent for lack of signal stays. */
export async function flushRuns(): Promise<{ sent: number; left: number; error?: string }> {
  let sent = 0;
  let error: string | undefined;
  for (const run of pending()) {
    try {
      const r = await logCircuit(run);
      if (r.error) error = r.error;
      keep(pending().filter((x) => x.runId !== run.runId));
      sent += 1;
    } catch { /* still no signal */ }
  }
  return { sent, left: pending().length, error };
}

/** The day's cardio routines, with a Start for each. */
export function Circuits({ ownerId, date, routines, today, canEdit, done }: { ownerId: string; date: string; routines: Routine[]; today: string[]; canEdit: boolean; /** Routines already logged on this day. */ done: { id: string; title: string }[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [running, setRunning] = useState<{ routine: Routine; sound: AudioContext | null } | null>(null);
  const [waiting, setWaiting] = useState<Run[]>([]);
  const [busy, startBusy] = useSafeTransition();

  // Anything done with no signal is sent when there is one.
  const flush = useCallback(async () => {
    const { sent, error } = await flushRuns();
    if (error) toast(t(error), { tone: "error" });
    setWaiting(pending());
    if (sent) router.refresh();
  }, [router, toast, t]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sends anything saved while offline
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [flush]);

  // Sound has to be switched on from a tap, so it's made here.
  const start = (routine: Routine) => {
    let sound: AudioContext | null = null;
    try { sound = new AudioContext(); } catch { /* no sound on this phone */ }
    setRunning({ routine, sound });
  };
  const record = (routine: Routine, minutes: number) => {
    queueRun({ ownerId, date, title: routine.name, minutes, routineId: routine.id });
    setWaiting(pending());
    void flush();
  };
  const undo = (id: string) => startBusy(async () => {
    try {
      const r = await deleteWorkout(id);
      if (r.error) toast(t(r.error), { tone: "error" });
      router.refresh();
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  const sorted = [...routines].sort((a, b) => Number(today.includes(b.id)) - Number(today.includes(a.id)));

  return (
    <section aria-label={t("Cardio routines")} className="space-y-2 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <h3 className="text-[13px] font-semibold">{t("Cardio routines")}</h3>
      {sorted.map((r) => {
        const log = done.find((x) => x.title === r.name);
        const sending = !log && waiting.some((x) => x.date === date && x.ownerId === ownerId && x.title === r.name);
        return (
        <div key={r.id} className="space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{r.name}{today.includes(r.id) ? <span className="ml-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium">{t("Planned")}</span> : null}</span>
            <span className="block text-[12px] text-fg-muted">{clockText(totalSeconds(r))} · {t("{n} moves", { n: r.moves.length })} · {t("{n} rounds", { n: r.rounds })}</span>
          </span>
          {canEdit ? <Link href={`/body/plan/routine?id=${r.id}`} className="px-1 text-[12.5px] underline">{t("Edit")}</Link> : null}
          <button type="button" onClick={() => start(r)} aria-label={t("Start {x}", { x: r.name })} className="rounded-xl bg-accent px-4 py-2 text-[13px] font-bold text-accent-fg">{log || sending ? t("Again") : t("Start")}</button>
        </div>
        {log ? (
          <p className="flex items-center gap-3 text-[13px] font-semibold"><span>✓ {t("Done")}</span><button type="button" disabled={busy} onClick={() => undo(log.id)} aria-label={t("Undo {x}", { x: r.name })} className="font-normal underline">{t("Undo")}</button></p>
        ) : sending ? (
          <p className="text-[13px] font-semibold">✓ {t("Done")}</p>
        ) : (
          <button type="button" onClick={() => record(r, Math.max(1, Math.round(totalSeconds(r) / 60)))} aria-label={t("Mark {x} done", { x: r.name })} className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">{t("Mark as done")}</button>
        )}
        </div>
        );
      })}
      {canEdit ? <Link href="/body/plan/routine" className="inline-block text-[12.5px] underline">+ {t("New routine")}</Link> : null}
      {waiting.length ? <p className="text-[12px] text-fg-muted">{t("{n} waiting to send", { n: waiting.length })}</p> : null}
      {running ? (
        <Timer
          routine={running.routine}
          sound={running.sound}
          onClose={() => setRunning(null)}
          onSave={(minutes) => record(running.routine, minutes)}
        />
      ) : null}
    </section>
  );
}

/** Full-screen countdown. The position comes from the clock, so it stays right if the phone slows the page down. */
export function Timer({ routine, sound, onClose, onSave }: { routine: Routine; sound: AudioContext | null; onClose: () => void; onSave: (minutes: number) => void }) {
  const t = useT();
  useAwake();
  const segments = useMemo(() => timeline(routine), [routine]);
  const [clock, setClock] = useState<{ base: number; since: number | null; worked: number }>(() => ({ base: 0, since: Date.now(), worked: 0 }));
  const [now, setNow] = useState(() => Date.now());
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem(MUTED) === "1"; } catch { return false; } });
  const [ended, setEnded] = useState<{ minutes: number; full: boolean } | null>(null);
  const said = useRef(-1);
  const beeped = useRef("");

  const ran = clock.since ? Math.max(0, (now - clock.since) / 1000) : 0;
  const elapsed = clock.base + ran;
  const at = positionAt(segments, elapsed);
  const index = at?.index ?? segments.length - 1;
  const seg = segments[index];
  const left = at?.left ?? 0;

  const beep = useCallback((hz: number, seconds: number) => {
    if (muted || !sound) return;
    try {
      void sound.resume();
      const o = sound.createOscillator(), g = sound.createGain();
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.25, sound.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + seconds);
      o.connect(g).connect(sound.destination);
      o.start();
      o.stop(sound.currentTime + seconds);
    } catch { /* sound isn't essential */ }
  }, [muted, sound]);
  const say = useCallback((text: string) => {
    if (muted || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }, [muted]);

  const finish = useCallback((full: boolean, worked: number) => {
    const minutes = Math.max(1, Math.round(worked / 60));
    if (full) onSave(minutes);
    else if (worked < 30) return onClose();
    setEnded({ minutes, full });
    setClock((c) => ({ ...c, since: null }));
  }, [onSave, onClose]);

  useEffect(() => {
    if (!clock.since || ended) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [clock.since, ended]);

  useEffect(() => {
    if (ended) return;
    if (!at) {
      beep(1200, 0.8);
      say("Done. Nice work.");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock reaching the end is what finishes it
      finish(true, clock.worked + ran);
      return;
    }
    if (said.current !== at.index) {
      said.current = at.index;
      if (seg.kind === "work") { beep(1000, 0.4); say(seg.move); }
      else say(`${seg.kind === "ready" ? "Get ready." : "Rest."} Next, ${seg.move}`);
    }
    const key = `${at.index}:${at.left}`;
    if (at.left <= 3 && clock.since && beeped.current !== key) { beeped.current = key; beep(700, 0.15); }
  }, [at, seg, ended, beep, say, finish, clock, ran]);

  useEffect(() => () => { window.speechSynthesis?.cancel(); void sound?.close().catch(() => {}); }, [sound]);

  const stamp = () => Date.now();
  const toggle = () => { const n = stamp(); setNow(n); setClock((c) => (c.since ? { base: c.base + (n - c.since) / 1000, since: null, worked: c.worked + (n - c.since) / 1000 } : { ...c, since: n })); };
  const jump = (to: number) => {
    const n = stamp();
    setNow(n);
    said.current = -1;
    setClock((c) => ({ base: startOf(segments, to), since: c.since ? n : null, worked: c.worked + (c.since ? (n - c.since) / 1000 : 0) }));
  };
  const close = () => { if (ended) return onClose(); finish(false, clock.worked + ran); };
  const next = segments.slice(index + 1).find((s) => s.kind === "work");
  const label = seg.kind === "work" ? t("Work") : seg.kind === "ready" ? t("Get ready") : seg.kind === "round" ? t("Round break") : t("Rest");
  const restOfIt = at ? Math.ceil(segments.reduce((a, s) => a + s.seconds, 0) - elapsed) : 0;
  const tone = seg.kind === "work" ? "bg-accent text-accent-fg" : "bg-ink text-cream";

  // Drawn on <body>: inside the page, a moving parent would trap it under the header and tab bar.
  if (ended) {
    return createPortal(
      <div role="dialog" aria-modal aria-label={routine.name} className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-ink p-6 text-center text-cream">
        <p className="font-display text-[34px] leading-tight">{ended.full ? t("Done. Nice work.") : t("Stopped early")}</p>
        <p>{routine.name} · {t("{n} min", { n: ended.minutes })}</p>
        {ended.full ? (
          <button type="button" onClick={onClose} className="rounded-full bg-yellow px-8 py-3 font-bold text-yellow-ink">{t("Close")}</button>
        ) : (
          <>
            <button type="button" onClick={() => { onSave(ended.minutes); onClose(); }} className="rounded-full bg-yellow px-8 py-3 font-bold text-yellow-ink">{t("Save {n} min", { n: ended.minutes })}</button>
            <button type="button" onClick={onClose} className="underline">{t("Don't save")}</button>
          </>
        )}
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div role="dialog" aria-modal aria-label={routine.name} className={cx("fixed inset-0 z-[70] flex flex-col items-center p-5 text-center", tone)}>
      <div className="flex w-full items-center justify-between">
        <button type="button" onClick={close} aria-label={t("Stop")} className="grid size-11 place-items-center"><X aria-hidden /></button>
        <b>{t("Round {n} of {total}", { n: seg.round, total: routine.rounds })}</b>
        <button type="button" onClick={() => setMuted((m) => { try { localStorage.setItem(MUTED, m ? "0" : "1"); } catch {} if (!m) window.speechSynthesis?.cancel(); return !m; })} aria-label={muted ? t("Sound on") : t("Sound off")} className="grid size-11 place-items-center">{muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}</button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="text-[15px] uppercase tracking-[0.15em]">{label}</p>
        <p className="font-display text-[34px] leading-tight">{seg.move}</p>
        <p role="timer" aria-label={t("Seconds left")} className="font-display text-[min(42vw,11rem)] leading-none tabular-nums">{left}</p>
        <div className="mt-3 h-2.5 w-64 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-yellow" style={{ width: `${Math.round(((seg.seconds - left) / seg.seconds) * 100)}%` }} /></div>
        <p className="mt-6 text-[14px] opacity-90">{seg.kind === "work" ? (next ? t("Next: {x}", { x: next.move }) : t("Last one")) : null}</p>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => jump(Math.max(0, index - 1))} className="rounded-full bg-cream px-4 py-2.5 text-ink">{t("Back")}</button>
        <button type="button" onClick={toggle} className="rounded-full bg-yellow px-10 py-4 text-[17px] font-bold text-yellow-ink">{clock.since ? t("Pause") : t("Resume")}</button>
        <button type="button" onClick={() => jump(index + 1)} className="rounded-full bg-cream px-4 py-2.5 text-ink">{t("Skip")}</button>
      </div>
      <p className="mt-4 pb-[env(safe-area-inset-bottom)] text-[13px] opacity-85">{t("{time} left", { time: clockText(restOfIt) })}</p>
    </div>,
    document.body,
  );
}
