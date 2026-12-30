"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useT } from "@/lib/i18n/client";
import { GOAL_AREAS } from "@/modules/goals/logic";
import type { GoalTemplate } from "@/modules/goals/templates";
import { TemplateChips } from "@/components/goals/template-chips";
import { addGoal } from "@/app/(app)/plan/actions";
import { MeasuredHint, type MeasuredContext } from "@/components/goals/measured-hint";
import type { ActionResult } from "@/lib/types";
import { useSafeActionState } from "@/lib/use-safe";

/** A new goal: pick a life area, say why it matters, set the finish line and list the steps (one per line). */
export function AddGoalForm({ canShare, measured }: { canShare: boolean; measured: MeasuredContext }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<GoalTemplate | null>(null);
  const [title, setTitle] = useState("");
  const [state, action] = useSafeActionState(async (prev: ActionResult | null, form: FormData) => {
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
    <Card className="space-y-3">
      <TemplateChips onPick={(g) => { setTpl(g); setTitle(t(g.title)); }} picked={tpl?.key} />
      <form key={tpl?.key ?? "blank"} action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("What do you want?")} className="sm:col-span-3"><Input name="title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Run a half marathon")} /></Field>
        {/* "Lose 6 kg" typed here would be ticked by hand and never see a weigh-in: offer the measured kind. */}
        <div className="sm:order-none sm:col-span-4 empty:hidden"><MeasuredHint title={title} ctx={measured} onDone={() => setOpen(false)} /></div>
        <Field label={t("Area")}>
          <Select name="area" defaultValue={tpl?.area ?? "health"}>
            {GOAL_AREAS.map((a) => <option key={a.key} value={a.key}>{a.emoji} {t(a.label)}</option>)}
          </Select>
        </Field>
        <Field label={t("Why it matters")} className="sm:col-span-4"><Input name="why" maxLength={500} defaultValue={tpl ? t(tpl.why) : ""} placeholder={t("So I can keep up with the kids on hikes")} /></Field>
        <Field label={t("Finish line")}><Input name="due_date" type="date" /></Field>
        <Field label={t("Steps, one per line")} className="sm:col-span-3"><Textarea name="steps" rows={tpl ? Math.min(tpl.steps.length, 6) : 3} defaultValue={tpl ? tpl.steps.map((x) => t(x)).join("\n") : ""} placeholder={t("Run 5 km without stopping")} /></Field>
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
