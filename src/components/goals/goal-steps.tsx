"use client";

import { useOptimistic, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Card, Field, Input, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { EditRecord } from "@/components/edit-record";
import { useToast, haptic } from "@/components/toaster";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";
import { GoalMountain } from "@/components/goals/mountain";
import { Burst } from "@/components/goals/burst";
import { goalProgress } from "@/modules/goals/logic";
import type { Goal, GoalMilestone } from "@/lib/types";
import { addMilestone, deleteMilestone, toggleMilestone, updateMilestone } from "@/app/(app)/plan/actions";
import { ActionForm } from "@/components/action-form";
import { useSafeTransition, useSafeActionState } from "@/lib/use-safe";

type Step = Pick<GoalMilestone, "id" | "title" | "due_date" | "done_at" | "position">;

/**
 * A goal's climb and its steps. Ticking a step moves the climber up the
 * mountain straight away (the save happens in the background); ticking the
 * last one plants the flag with confetti.
 */
export function GoalSteps({ goal, steps, canWrite, dueText }: { goal: Pick<Goal, "id" | "status" | "title">; steps: Step[]; canWrite: boolean; dueText: Record<string, string> }) {
  const t = useT();
  const { toast } = useToast();
  const [items, setItems] = useOptimistic(steps, (cur, a: { id: string; done: boolean }) => cur.map((m) => (m.id === a.id ? { ...m, done_at: a.done ? "now" : null } : m)));
  const [, start] = useSafeTransition();
  const [burst, setBurst] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [addState, addAction] = useSafeActionState(addMilestone.bind(null, goal.id), null);

  // While the save is in flight the goal may still say "active"; judge by the steps shown.
  const progress = goalProgress({ status: "active" }, items);
  const allDone = progress.total > 0 && progress.done === progress.total;

  function tick(m: Step) {
    if (!canWrite) return;
    const done = !m.done_at;
    start(async () => {
      setItems({ id: m.id, done });
      if (done) haptic(10);
      const r = await toggleMilestone(m.id, done);
      if (r.error) return void toast(r.error, { tone: "error" });
      if (r.goalDone) {
        haptic([15, 60, 15]);
        setConfetti((n) => n + 1);
        setTimeout(() => setConfetti(0), 2400);
      } else if (done) {
        setBurst(m.id);
        setTimeout(() => setBurst((b) => (b === m.id ? null : b)), 900);
      }
    });
  }

  return (
    <div className="space-y-4">
      {confetti ? <Confetti seed={`${goal.id}${confetti}`} /> : null}
      <Card className="overflow-hidden !p-0" style={{ background: "linear-gradient(180deg, var(--accent-soft), var(--surface))" }}>
        <GoalMountain pct={progress.pct} label={t("{n}% of the way to the summit", { n: progress.pct })} />
        <div className="flex items-end justify-between gap-3 px-4 pb-4 sm:px-5">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-fg-muted">{allDone ? t("Summit reached") : t("The climb")}</p>
            <p className="text-[34px] font-display leading-none tracking-[-0.04em] tabular">{progress.done}/{progress.total || 0}</p>
          </div>
          <p className="max-w-[16rem] text-right text-[13px] text-fg-muted">
            {allDone ? t("Every step is done. Flag planted.") : progress.total ? t("{n} steps to go", { n: progress.total - progress.done }) : t("Add the first step to start the climb.")}
          </p>
        </div>
      </Card>

      {items.length ? (
        <ul className="space-y-2">
          {items.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]">
              <button
                type="button"
                onClick={() => tick(m)}
                disabled={!canWrite}
                aria-pressed={Boolean(m.done_at)}
                aria-label={m.done_at ? t("Mark not done: {title}", { title: m.title }) : t("Mark done: {title}", { title: m.title })}
                className={cx("pressable relative grid size-8 shrink-0 place-items-center rounded-full border-2 transition", m.done_at ? "border-accent bg-accent text-accent-fg" : "border-border bg-bg text-transparent hover:border-accent")}
              >
                <Check className="size-4" strokeWidth={3} aria-hidden />
                {burst === m.id ? <Burst /> : null}
              </button>
              <span className="min-w-0 flex-1">
                <span className={cx("block text-[15px] font-medium", m.done_at && "text-fg-muted line-through")}>{m.title}</span>
                {dueText[m.id] ? <span className="block text-[12px] text-fg-muted">{dueText[m.id]}</span> : null}
              </span>
              {canWrite ? (
                <span className="flex items-center gap-1">
                  <EditRecord
                    fields={[
                      { name: "title", label: t("Step"), type: "text", maxLength: 160, required: true },
                      { name: "due_date", label: t("Due"), type: "date" },
                    ]}
                    values={{ title: m.title, due_date: m.due_date }}
                    onSave={updateMilestone.bind(null, m.id)}
                  />
                  <ActionForm action={deleteMilestone.bind(null, m.id)}>
                    <button className="grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-danger" aria-label={t("Delete step")}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </ActionForm>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {canWrite ? (
        <Card>
          <form action={addAction} className="grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
            <Field label={t("Add a step")}><Input name="title" required maxLength={160} placeholder={t("Share the plan with stakeholders")} /></Field>
            <Field label={t("Due")}><Input name="due_date" type="date" /></Field>
            <SubmitButton variant="secondary">{t("Add")}</SubmitButton>
            <div className="sm:col-span-3"><ActionMessage state={addState} /></div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
