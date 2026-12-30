"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Flame, Mountain, Pause, Play } from "lucide-react";
import { Button, Card, Field, Select, cx } from "@/components/ui";
import { useToast, haptic } from "@/components/toaster";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";
import { FocusScene } from "@/components/goals/focus-scene";
import { finishFocus, startFocus } from "@/app/(app)/plan/tasks-actions";
import { STOPS, clockMMSS, secondsLeft, sessionProgress } from "@/modules/goals/plan";
import type { FocusTheme } from "@/lib/types";
import { useSafeTransition } from "@/lib/use-safe";

export type RunningFocus = { id: string; started_at: string; planned_minutes: number; theme: FocusTheme; goalId: string | null; taskId: string | null };
export type FocusGoal = { id: string; title: string; color: string; stop: number; summits: number };
export type FocusTask = { id: string; title: string; est: number; goalId: string | null };

const PRESETS = [15, 25, 45, 60];

/**
 * The focus timer. A session is stored with its start time, so closing the tab,
 * locking the phone or coming back later all land on the right second; it is
 * finished here the moment the time is up (or when you stop it early).
 */
export function FocusTimer({
  running,
  goals,
  tasks,
  defaultTheme,
  todayMinutes,
}: {
  running: RunningFocus | null;
  goals: FocusGoal[];
  tasks: FocusTask[];
  defaultTheme: FocusTheme;
  todayMinutes: number;
}) {
  const t = useT();
  const { toast } = useToast();
  const [pending, startT] = useSafeTransition();
  const [theme, setTheme] = useState<FocusTheme>(running?.theme ?? defaultTheme);
  const [goalId, setGoalId] = useState<string>(running?.goalId ?? "");
  const [taskId, setTaskId] = useState<string>(running?.taskId ?? "");
  const [minutes, setMinutes] = useState(25);
  const [live, setLive] = useState<RunningFocus | null>(null);
  const [ended, setEnded] = useState<{ id: string; completed: boolean; summit: boolean; goalTitle: string | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const finishing = useRef<string | null>(null);
  const [confetti, setConfetti] = useState(0);

  const cur = running ?? live;
  const active = cur && cur.id !== ended?.id ? cur : null;
  const left = active ? secondsLeft({ started_at: active.started_at, planned_minutes: active.planned_minutes }, now) : 0;
  const progress = active ? sessionProgress({ started_at: active.started_at, planned_minutes: active.planned_minutes }, now) : 0;
  const goalOf = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const shownGoal = goalOf.get(active ? (active.goalId ?? "") : goalId) ?? null;
  const stop = shownGoal?.stop ?? 0;

  // Tick, from the real clock each time so a backgrounded tab catches up.
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    const wake = () => setNow(Date.now());
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [active]);

  // Show the time in the tab while it runs.
  useEffect(() => {
    if (!active) return;
    const before = document.title;
    document.title = `${clockMMSS(left)} · ${before}`;
    return () => {
      document.title = before;
    };
  }, [active, left]);

  function finish(s: RunningFocus, completed: boolean) {
    if (finishing.current === s.id) return;
    finishing.current = s.id;
    const g = s.goalId ? (goalOf.get(s.goalId) ?? null) : null;
    const summit = completed && s.theme === "climb" && (g?.stop ?? 0) + 1 === STOPS;
    startT(async () => {
      const r = await finishFocus(s.id, completed, completed && Boolean(s.taskId));
      if (r.error) {
        finishing.current = null;
        return void toast(r.error, { tone: "error" });
      }
      setEnded({ id: s.id, completed, summit, goalTitle: g?.title ?? null });
      setLive(null);
      if (completed) {
        haptic(summit ? [15, 60, 15, 60, 30] : [15, 60, 15]);
        if (summit) {
          setConfetti((n) => n + 1);
          setTimeout(() => setConfetti(0), 2600);
        }
      }
    });
  }

  useEffect(() => {
    if (active && left === 0) finish(active, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, left]);

  function begin() {
    startT(async () => {
      const r = await startFocus({ goalId: goalId || null, taskId: taskId || null, minutes, theme });
      if (r.error || !r.id) return void toast(r.error ?? t("Couldn't start the session."), { tone: "error" });
      haptic(10);
      finishing.current = null;
      setEnded(null);
      setNow(Date.now());
      setLive({ id: r.id, started_at: new Date().toISOString(), planned_minutes: minutes, theme, goalId: goalId || null, taskId: taskId || null });
    });
  }

  const picks = tasks.filter((x) => !goalId || x.goalId === goalId || x.goalId === null);
  const sceneTheme = active ? active.theme : theme;
  const sceneLabel = active
    ? t("{time} left", { time: clockMMSS(left) })
    : sceneTheme === "climb"
      ? t("A climber at camp {n} of {total}", { n: stop, total: STOPS })
      : t("A fire, ready to light your focus");

  return (
    <div className="space-y-4">
      {confetti ? <Confetti seed={`summit${confetti}`} /> : null}
      <Card className="overflow-hidden !p-0" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <FocusScene theme={sceneTheme} progress={active ? progress : 0} stop={stop} label={sceneLabel} />
        <div className="px-4 pb-5 pt-3 text-center sm:px-5">
          {active ? (
            <>
              <p className="text-[56px] font-display leading-none tracking-[-0.04em] tabular" aria-live="off">{clockMMSS(left)}</p>
              <p className="mt-2 text-[13px] text-fg-muted">
                {shownGoal ? shownGoal.title : t("Open focus")} · {active.planned_minutes} {t("min")}
              </p>
              <Button variant="ghost" size="sm" className="mt-3" pending={pending} onClick={() => finish(active, false)}>
                <Pause className="size-4" aria-hidden /> {t("Stop early")}
              </Button>
            </>
          ) : (
            <>
              <p className="text-[34px] font-display leading-none tracking-[-0.04em] tabular">{minutes}:00</p>
              <p className="mt-2 text-[13px] text-fg-muted">{todayMinutes ? t("{n} min focused today", { n: todayMinutes }) : t("Nothing focused yet today")}</p>
            </>
          )}
        </div>
      </Card>

      {ended ? (
        <Card className="text-center" role="status">
          <p className="text-[17px] font-semibold">
            {!ended.completed ? t("Stopped early. The time you did spend still counts.") : ended.summit ? t("You reached the summit.") : sceneTheme === "fire" ? t("The fire held. Well done.") : t("One camp closer.")}
          </p>
          {ended.completed && ended.goalTitle ? <p className="mt-1 text-[13px] text-fg-muted">{ended.summit ? t("{title} is that much closer to done.", { title: ended.goalTitle }) : ended.goalTitle}</p> : null}
        </Card>
      ) : null}

      {!active ? (
        <Card className="space-y-4">
          <div role="radiogroup" aria-label={t("Theme")} className="grid grid-cols-2 gap-2">
            {(["climb", "fire"] as const).map((k) => (
              <button
                key={k}
                role="radio"
                aria-checked={theme === k}
                onClick={() => setTheme(k)}
                className={cx("pressable flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-[15px]", theme === k ? "border-transparent bg-fg font-medium text-bg" : "border-border text-fg-muted")}
              >
                {k === "climb" ? <Mountain className="size-4" aria-hidden /> : <Flame className="size-4" aria-hidden />}
                {k === "climb" ? t("Summit climb") : t("Campfire")}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label={t("Length")} className="flex flex-wrap gap-2">
            {PRESETS.map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={minutes === m}
                onClick={() => setMinutes(m)}
                className={cx("pressable rounded-full px-4 py-2 text-[14px] tabular", minutes === m ? "bg-accent font-medium text-white" : "bg-surface-2 text-fg-muted")}
              >
                {m} {t("min")}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("For goal")}>
              <Select value={goalId} onChange={(e) => { setGoalId(e.target.value); setTaskId(""); }}>
                <option value="">{t("No goal")}</option>
                {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </Select>
            </Field>
            <Field label={t("Working on")}>
              <Select
                value={taskId}
                onChange={(e) => {
                  setTaskId(e.target.value);
                  const x = tasks.find((k) => k.id === e.target.value);
                  if (x) {
                    if (x.goalId && !goalId) setGoalId(x.goalId);
                    const near = PRESETS.reduce((a, b) => (Math.abs(b - x.est) < Math.abs(a - x.est) ? b : a));
                    setMinutes(near);
                  }
                }}
              >
                <option value="">{t("Anything")}</option>
                {picks.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </Select>
            </Field>
          </div>
          <Button className="w-full" pending={pending} onClick={begin}>
            <Play className="size-4" aria-hidden /> {theme === "climb" ? t("Start climbing") : t("Light the fire")}
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
