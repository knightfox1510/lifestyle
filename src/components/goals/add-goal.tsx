"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useT } from "@/lib/i18n/client";
import { GOAL_AREAS } from "@/modules/goals/logic";
import { addGoal } from "@/app/(app)/plan/actions";
import type { ActionResult } from "@/lib/types";

/** A new goal: pick a life area, say why it matters, set the finish line and list the steps (one per line). */
export function AddGoalForm({ canShare }: { canShare: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (prev: ActionResult | null, form: FormData) => {
    const r = await addGoal(prev, form);
    if (r.ok && r.id) router.push(`/plan/${r.id}`);
    return r;
  }, null);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border px-4 py-3.5 text-left text-[15px] text-fg-muted hover:bg-surface">
        <Plus className="size-4" aria-hidden /> {t("Add a goal")}
      </button>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("What do you want?")} className="sm:col-span-3"><Input name="title" required maxLength={120} placeholder={t("Run a half marathon")} /></Field>
        <Field label={t("Area")}>
          <Select name="area" defaultValue="health">
            {GOAL_AREAS.map((a) => <option key={a.key} value={a.key}>{a.emoji} {t(a.label)}</option>)}
          </Select>
        </Field>
        <Field label={t("Why it matters")} className="sm:col-span-4"><Input name="why" maxLength={500} placeholder={t("So I can keep up with the kids on hikes")} /></Field>
        <Field label={t("Finish line")}><Input name="due_date" type="date" /></Field>
        <Field label={t("Steps, one per line")} className="sm:col-span-3"><Textarea name="steps" rows={3} placeholder={t("Run 5 km without stopping")} /></Field>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
          {canShare ? <Checkbox name="scope" value="household" label={t("A shared goal (we both see it and tick it off)")} /> : null}
          <SubmitButton>{t("Save goal")}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-fg-muted hover:text-fg">{t("Cancel")}</button>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
