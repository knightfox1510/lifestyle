"use client";

import { useOptimistic, useState } from "react";
import { Check, Plus, Undo2 } from "lucide-react";
import { Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { EditRecord } from "@/components/edit-record";
import { useToast, haptic } from "@/components/toaster";
import { Burst } from "@/components/goals/burst";
import { useT } from "@/lib/i18n/client";
import { addChore, archiveChore, completeChore, deleteChore, undoChore, updateChore } from "@/app/(app)/chores/actions";
import type { ActionResult } from "@/lib/types";
import { useSafeTransition, useSafeActionState } from "@/lib/use-safe";

export type ChoreRow = { id: string; name: string; emoji: string; points: number; every: number; due: string; overdue: boolean; turn: string | null; mine: boolean; everyLabel: string };

/** One chore with a big Done button: it ticks off at once and the server catches up. Undo is offered right after. */
export function ChoreItem({ row }: { row: ChoreRow }) {
  const t = useT();
  const { toast } = useToast();
  const [done, setDone] = useOptimistic(false, (_, v: boolean) => v);
  const [burst, setBurst] = useState(0);
  const [, start] = useSafeTransition();

  function complete() {
    start(async () => {
      setDone(true);
      haptic(10);
      setBurst((n) => n + 1);
      const r = await completeChore(row.id);
      if (r.error) return void toast(r.error, { tone: "error" });
      toast(t("{name} done. +{n} points", { name: row.name, n: r.points ?? row.points }), { stamp: false, undo: r.logId ? () => undoChore(r.logId!) : undefined });
    });
  }

  return (
    <div className={cx("flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5 transition-opacity", done && "opacity-50")}>
      <span className="relative">
        <button disabled={done} onClick={complete} aria-label={t("Mark {name} done", { name: row.name })} className={cx("pressable grid size-10 place-items-center rounded-full border", done ? "border-transparent bg-accent text-white" : "border-border")}>
          {done ? <Check className="size-5" aria-hidden /> : <span className="text-[18px]" aria-hidden>{row.emoji}</span>}
        </button>
        {burst ? <Burst key={burst} /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx("truncate text-[15px]", done && "line-through")}>{row.name}</p>
        <p className="text-[12px] text-fg-muted">
          <span className={row.overdue ? "text-danger" : undefined}>{row.due}</span>
          {" · "}{row.everyLabel}{" · "}{row.points === 1 ? t("1 point") : t("{n} points", { n: row.points })}
          {row.turn ? <> · <span className={row.mine ? "font-medium text-accent" : undefined}>{row.mine ? t("Your turn") : t("{name}'s turn", { name: row.turn })}</span></> : null}
        </p>
      </div>
      <EditRecord
        label={t("Edit chore")}
        fields={[
          { name: "name", label: t("Chore"), type: "text", maxLength: 100, required: true },
          { name: "emoji", label: t("Emoji"), type: "text", maxLength: 8 },
          { name: "every_days", label: t("Every (days)"), type: "number", min: 1, max: 365, step: 1 },
          { name: "points", label: t("Points"), type: "number", min: 1, max: 10, step: 1 },
        ]}
        values={{ name: row.name, emoji: row.emoji === "🧹" ? "" : row.emoji, every_days: row.every, points: row.points }}
        onSave={updateChore.bind(null, row.id)}
      />
    </div>
  );
}

/** Remove or stop a chore for good. */
export function ChoreAdmin({ id, name }: { id: string; name: string }) {
  const t = useT();
  const { toast } = useToast();
  const [, start] = useSafeTransition();
  return (
    <div className="flex items-center gap-3 py-2 text-[14px]">
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <button onClick={() => start(async () => { const r = await archiveChore(id); if (r.error) toast(r.error, { tone: "error" }); })} className="text-[13px] text-fg-muted hover:text-fg">{t("Stop")}</button>
      <button onClick={() => start(async () => { const r = await deleteChore(id); if (r.error) toast(r.error, { tone: "error" }); })} className="text-[13px] text-danger hover:underline">{t("Delete")}</button>
    </div>
  );
}

/** A completion in the recent list; yours can be undone. */
export function RecentRow({ logId, chore, who, when, points, mine }: { logId: string; chore: string; who: string; when: string; points: number; mine: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <li className="flex items-center gap-3 py-2.5 text-[14px]">
      <span className="min-w-0 flex-1">
        <span className="block truncate">{chore}</span>
        <span className="block text-[12px] text-fg-muted">{who} · {when}</span>
      </span>
      <span className="shrink-0 text-fg-muted tabular">+{points}</span>
      {mine ? (
        <Button variant="ghost" size="sm" pending={pending} onClick={() => start(async () => { const r = await undoChore(logId); if (r.error) toast(r.error, { tone: "error" }); })} aria-label={t("Undo {name}", { name: chore })}>
          <Undo2 className="size-4" aria-hidden />
        </Button>
      ) : null}
    </li>
  );
}

export function AddChoreForm({ canAlternate }: { canAlternate: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useSafeActionState(async (prev: ActionResult | null, form: FormData) => addChore(prev, form), null);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border px-4 py-3.5 text-left text-[15px] text-fg-muted hover:bg-surface">
        <Plus className="size-4" aria-hidden /> {t("Add a chore")}
      </button>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("Chore")} className="sm:col-span-3"><Input name="name" required maxLength={100} placeholder={t("Take out the bins")} autoFocus /></Field>
        <Field label={t("Emoji")}><Input name="emoji" maxLength={8} placeholder="🗑️" /></Field>
        <Field label={t("Every (days)")}><Input name="every_days" type="number" min={1} max={365} defaultValue={7} /></Field>
        <Field label={t("Points")} hint={t("Bigger jobs, more points")}>
          <Select name="points" defaultValue="1">
            {[1, 2, 3, 5, 8].map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </Field>
        {canAlternate ? (
          <Field label={t("Who does it?")} className="sm:col-span-2">
            <Select name="assign" defaultValue="anyone">
              <option value="anyone">{t("Whoever gets to it")}</option>
              <option value="alternate">{t("We take turns")}</option>
            </Select>
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
          <SubmitButton>{t("Save chore")}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-fg-muted hover:text-fg">{t("Close")}</button>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
