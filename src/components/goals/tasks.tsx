"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { CalendarClock, Check, Plus, Sparkles, Trash2, Video } from "lucide-react";
import { Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useToast, haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { Burst } from "@/components/goals/burst";
import { addTask, autoPlanToday, deleteTask, planForToday, planTask, toggleTask } from "@/app/(app)/plan/tasks-actions";
import { clockLabel } from "@/modules/goals/plan";
import type { ActionResult } from "@/lib/types";

export type TaskRow = {
  id: string;
  title: string;
  est: number;
  due: string | null; // display label
  overdue: boolean;
  start: string | null; // "HH:MM" if timed today
  plannedToday: boolean;
  done: boolean;
  goalTitle: string | null;
  color: string;
};
export type DayItem =
  | { kind: "meeting"; start: string; end: string; title: string; online: boolean; tentative: boolean }
  | { kind: "task"; start: string; end: string; row: TaskRow }
  | { kind: "gap"; start: string; end: string; minutes: number };

const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

/** "Plan my day": fits the open tasks into the gaps between meetings. */
export function PlanMyDay({ connected }: { connected: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      pending={pending}
      onClick={() =>
        start(async () => {
          const r = await autoPlanToday();
          if (r.error) return void toast(r.error, { tone: "error" });
          haptic(10);
          toast(
            r.placed
              ? r.left
                ? t("Planned {n} tasks. {m} didn't fit today.", { n: r.placed, m: r.left })
                : t("Planned {n} tasks into your day.", { n: r.placed })
              : t("Nothing to plan, or no room left today."),
          );
        })
      }
    >
      <Sparkles className="size-4" aria-hidden /> {connected ? t("Plan my day around meetings") : t("Plan my day")}
    </Button>
  );
}

/** Today's timeline: meetings, planned tasks and the free gaps between them. */
export function DayTimeline({ items, canWrite }: { items: DayItem[]; canWrite: boolean }) {
  const t = useT();
  if (!items.length) return <p className="text-[14px] text-fg-muted">{t("Nothing on today's timeline yet. Add a task and tap Plan my day.")}</p>;
  return (
    <ol className="space-y-1.5">
      {items.map((it, i) =>
        it.kind === "gap" ? (
          <li key={i} className="flex items-center gap-3 pl-1 text-[12px] text-fg-muted">
            <span className="w-16 shrink-0 tabular">{clockLabel(it.start)}</span>
            <span className="h-px flex-1 border-t border-dashed border-border" />
            <span>{t("{time} free", { time: dur(it.minutes) })}</span>
          </li>
        ) : it.kind === "meeting" ? (
          <li key={i} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
            <span className="w-16 shrink-0 text-[12px] tabular text-fg-muted">{clockLabel(it.start)}</span>
            <span className="min-w-0 flex-1 truncate text-[14px]">{it.title}</span>
            {it.online ? <Video className="size-4 shrink-0 text-fg-muted" aria-label={t("Online")} /> : null}
            {it.tentative ? <span className="text-[11px] text-fg-muted">{t("Tentative")}</span> : null}
          </li>
        ) : (
          <li key={i}>
            <TaskItem row={it.row} canWrite={canWrite} clock={clockLabel(it.start)} />
          </li>
        ),
      )}
    </ol>
  );
}

/** One task: tick, time-of-day, estimate, and (when allowed) plan for today or delete. */
export function TaskItem({ row, canWrite, clock }: { row: TaskRow; canWrite: boolean; clock?: string }) {
  const t = useT();
  const { toast } = useToast();
  const [done, setDone] = useOptimistic(row.done, (_, v: boolean) => v);
  const [burst, setBurst] = useState(0);
  const [, start] = useTransition();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5">
      <span className="relative">
        <button
          disabled={!canWrite}
          aria-label={done ? t("Mark not done") : t("Mark done")}
          aria-pressed={done}
          onClick={() =>
            start(async () => {
              const next = !done;
              setDone(next);
              if (next) {
                haptic(10);
                setBurst((n) => n + 1);
              }
              const r = await toggleTask(row.id, next);
              if (r.error) toast(r.error, { tone: "error" });
            })
          }
          className={cx("pressable grid size-7 place-items-center rounded-full border", done ? "border-transparent text-white" : "border-border")}
          style={done ? { background: row.color } : undefined}
        >
          {done ? <Check className="size-4" aria-hidden /> : null}
        </button>
        {burst ? <Burst key={burst} color={row.color} /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx("truncate text-[15px]", done && "text-fg-muted line-through")}>{row.title}</p>
        <p className="truncate text-[12px] text-fg-muted">
          {clock ? <span className="tabular">{clock} · </span> : null}
          {dur(row.est)}
          {row.goalTitle ? <> · <span style={{ color: row.color }}>{row.goalTitle}</span></> : null}
          {row.due ? <span className={row.overdue ? "text-danger" : undefined}> · {row.due}</span> : null}
        </p>
      </div>
      {canWrite && !done ? (
        <div className="flex shrink-0 items-center gap-1">
          {!row.plannedToday ? (
            <button
              aria-label={t("Plan for today")}
              title={t("Plan for today")}
              onClick={() => start(async () => { const r = await planForToday(row.id); if (r.error) toast(r.error, { tone: "error" }); })}
              className="pressable grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2"
            >
              <CalendarClock className="size-4" aria-hidden />
            </button>
          ) : (
            <button
              aria-label={t("Take off today")}
              title={t("Take off today")}
              onClick={() => start(async () => { const r = await planTask(row.id, null, null); if (r.error) toast(r.error, { tone: "error" }); })}
              className="pressable grid size-8 place-items-center rounded-full text-accent hover:bg-surface-2"
            >
              <CalendarClock className="size-4" aria-hidden />
            </button>
          )}
          <button aria-label={t("Delete task")} onClick={() => start(async () => { await deleteTask(row.id); })} className="pressable grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2">
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Quick add: a title, how long it takes, which goal it serves. */
export function AddTaskForm({ goals }: { goals: { id: string; title: string }[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (prev: ActionResult | null, form: FormData) => addTask(prev, form), null);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border px-4 py-3.5 text-left text-[15px] text-fg-muted hover:bg-surface">
        <Plus className="size-4" aria-hidden /> {t("Add a task")}
      </button>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("What needs doing?")} className="sm:col-span-4"><Input name="title" required maxLength={160} placeholder={t("Draft the Q1 plan")} autoFocus /></Field>
        <Field label={t("How long (minutes)")}>
          <Select name="est_minutes" defaultValue="25">
            {[15, 25, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label={t("For goal")} className="sm:col-span-2">
          <Select name="goal_id" defaultValue="">
            <option value="">{t("No goal")}</option>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </Select>
        </Field>
        <Field label={t("Due")}><Input name="due_date" type="date" /></Field>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
          <SubmitButton>{t("Save task")}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-fg-muted hover:text-fg">{t("Close")}</button>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
