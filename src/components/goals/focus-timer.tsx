"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { haptic } from "@/components/toaster";
import { Burst } from "@/components/goals/burst";
import { TRAIL, trailPoint } from "@/modules/goals/logic";
import { FOCUS_PRESETS, FOCUS_STORE_KEY, focusProgress, formatClock, minutesOn, parseSessions, remainingSeconds, type FocusSession } from "@/modules/goals/focus";

export type FocusGoal = { id: string; title: string };

/** The climber walks the trail as the minutes pass; a fire burns beside the clock. */
export function FocusClimb({ pct, running, label }: { pct: number; running: boolean; label: string }) {
  const p = trailPoint(Math.round(pct * 100));
  return (
    <svg viewBox="0 0 362 190" role="img" aria-label={label} className="block w-full">
      <circle cx="248" cy="34" r="26" fill="var(--sun)" opacity=".18" />
      <circle cx="248" cy="34" r="14" fill="var(--sun)" />
      <path d="M0 190 L30 150 L110 118 L190 92 L270 66 L334 34 L362 70 V190Z" fill="color-mix(in oklab, var(--accent) 14%, var(--surface))" />
      <path d="M0 190 L60 160 L110 150 L190 128 L270 110 L362 100 V190Z" fill="color-mix(in oklab, var(--accent) 28%, var(--surface))" />
      <path d={`M${TRAIL.map((t) => t.join(" ")).join(" L")}`} fill="none" stroke="var(--accent)" strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" />
      <path d="M334 34 v-30" stroke="var(--fg)" strokeWidth="2.5" />
      <path d="M334 4 l16 5 l-16 6z" fill="var(--sun)" stroke="var(--fg)" strokeWidth="1.5" />
      <g transform="translate(36 176)">
        <path d="M-12 0 h24" stroke="var(--fg)" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M0 -4 C-9 -10 -5 -20 0 -28 C2 -20 9 -16 6 -8 C5 -5 2 -4 0 -4Z"
          fill="var(--sun)"
          stroke="var(--danger)"
          strokeWidth="1.5"
          className={running ? "motion-safe:animate-pulse" : ""}
          opacity={running ? 1 : 0.45}
        />
      </g>
      <g style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: "transform .9s linear" }}>
        <circle cx="0" cy="-22" r="5" fill="var(--danger)" />
        <rect x="-5" y="-17" width="10" height="13" rx="4" fill="var(--cat-water)" />
        <rect x="-8" y="-16" width="4" height="9" rx="2" fill="var(--accent)" />
        <path d="M-3 -4 v5 M3 -4 v5" stroke="var(--fg)" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

type Run = { endsAt: number; total: number; goal: FocusGoal | null };

export function FocusTimer({ goals, initialGoalId, tz, today }: { goals: FocusGoal[]; initialGoalId?: string | null; tz: string; today: string }) {
  const t = useT();
  const [minutes, setMinutes] = useState<number>(25);
  const [goalId, setGoalId] = useState<string>(goals.some((g) => g.id === initialGoalId) ? (initialGoalId as string) : "");
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [done, setDone] = useState(false);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const finished = useRef(false);

  useEffect(() => {
    // Read after mount: localStorage does not exist on the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessions(parseSessions(localStorage.getItem(FOCUS_STORE_KEY)));
  }, []);

  useEffect(() => {
    if (!run) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [run]);

  const total = run ? run.total : minutes * 60;
  const left = run ? remainingSeconds(run.endsAt, now) : total;
  const pct = run ? focusProgress(total, left) : 0;

  useEffect(() => {
    if (!run || left > 0 || finished.current) return;
    finished.current = true;
    const s: FocusSession = { goalId: run.goal?.id ?? null, goalTitle: run.goal?.title ?? null, minutes: Math.round(run.total / 60), endedAt: new Date().toISOString() };
    const next = [...parseSessions(localStorage.getItem(FOCUS_STORE_KEY)), s].slice(-50);
    try { localStorage.setItem(FOCUS_STORE_KEY, JSON.stringify(next)); } catch { /* storage full or blocked: the timer still worked */ }
    haptic([15, 60, 15]);
    setSessions(next);
    setRun(null);
    setDone(true);
  }, [run, left]);

  function start() {
    finished.current = false;
    const t0 = Date.now();
    setNow(t0);
    setDone(false);
    setRun({ endsAt: t0 + minutes * 60_000, total: minutes * 60, goal: goals.find((g) => g.id === goalId) ?? null });
    haptic(10);
  }
  function stop() {
    setRun(null);
  }

  const todayMin = minutesOn(sessions, today, tz);
  const running = !!run;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[24px] shadow-[0_0_0_1px_var(--border)]" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <FocusClimb pct={pct} running={running} label={t("{n}% of the way up", { n: Math.round(pct * 100) })} />
        <div className="relative px-4 pb-5 text-center">
          <p className="text-[56px] font-semibold leading-none tracking-[-0.04em] tabular" role="timer" aria-live="off" data-testid="focus-clock">{formatClock(left)}</p>
          <p className="mt-1 text-[13px] text-fg-muted">
            {running ? (run?.goal ? t("Climbing for {goal}", { goal: run.goal.title }) : t("Climbing")) : done ? t("You reached the summit. Well done.") : t("Pick a length and start the climb.")}
          </p>
          {done ? <div className="absolute left-1/2 top-2 size-10 -translate-x-1/2"><Burst /></div> : null}
        </div>
      </div>

      {!running ? (
        <div className="space-y-3 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
          <div role="radiogroup" aria-label={t("Minutes")} className="flex gap-2">
            {FOCUS_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={minutes === m}
                onClick={() => setMinutes(m)}
                className={cx("pressable h-10 flex-1 rounded-full text-[14px] font-medium tabular", minutes === m ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg-muted")}
              >
                {m}
              </button>
            ))}
          </div>
          {goals.length ? (
            <label className="block text-[13px] text-fg-muted">
              {t("For which goal?")}
              <select value={goalId} onChange={(e) => setGoalId(e.target.value)} className="mt-1 h-11 w-full rounded-xl bg-surface-2 px-3 text-[15px] text-fg">
                <option value="">{t("No particular goal")}</option>
                {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
            </label>
          ) : null}
          <button type="button" onClick={start} className="pressable flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-medium text-accent-fg">
            <Play className="size-4" aria-hidden /> {t("Start climbing")}
          </button>
        </div>
      ) : (
        <button type="button" onClick={stop} className="pressable flex h-12 w-full items-center justify-center gap-2 rounded-full bg-surface-2 text-[15px] font-medium shadow-[0_0_0_1px_var(--border)]">
          <Pause className="size-4" aria-hidden /> {t("Stop here")}
        </button>
      )}

      <p className="flex items-center justify-center gap-1.5 text-[13px] text-fg-muted">
        <RotateCcw className="size-3.5" aria-hidden /> {t("Focused today: {n} min", { n: todayMin })}
      </p>
    </div>
  );
}
