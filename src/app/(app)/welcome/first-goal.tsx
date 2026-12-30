"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useT } from "@/lib/i18n/client";
import { GOAL_AREAS } from "@/modules/goals/logic";
import type { GoalTemplate } from "@/modules/goals/templates";
import { TemplateChips } from "@/components/goals/template-chips";
import { addGoal } from "@/app/(app)/plan/actions";
import type { ActionResult } from "@/lib/types";
import { useSafeActionState } from "@/lib/use-safe";

/** The first welcome step: one goal that matters, with up to three steps. It can be skipped with Next. */
export function FirstGoal() {
  const t = useT();
  const [state, action] = useSafeActionState(async (prev: ActionResult | null, form: FormData) => addGoal(prev, form), null);
  const [tpl, setTpl] = useState<GoalTemplate | null>(null);
  const saved = Boolean(state?.ok);
  if (saved) {
    return (
      <Card className="flex items-center gap-3 !bg-accent-soft">
        <span className="grid size-9 place-items-center rounded-full bg-accent text-accent-fg"><Check className="size-5" aria-hidden /></span>
        <p className="text-[15px] font-medium">{t("Your first goal is on the mountain. Add more any time from Plan.")}</p>
      </Card>
    );
  }
  return (
    <Card className="space-y-3">
      <TemplateChips onPick={setTpl} picked={tpl?.key} />
      <form key={tpl?.key ?? "blank"} action={action} className="grid gap-3">
        <Field label={t("What do you want?")}><Input name="title" required maxLength={120} defaultValue={tpl ? t(tpl.title) : ""} placeholder={t("Run a half marathon")} /></Field>
        <Field label={t("Area")}>
          <Select name="area" defaultValue={tpl?.area ?? "health"}>
            {GOAL_AREAS.map((a) => <option key={a.key} value={a.key}>{a.emoji} {t(a.label)}</option>)}
          </Select>
        </Field>
        <Field label={t("Steps, one per line")} hint={t("Two or three to start. You can add more later.")}><Textarea name="steps" rows={3} defaultValue={tpl ? tpl.steps.slice(0, 5).map((x) => t(x)).join("\n") : ""} placeholder={t("Run 5 km without stopping")} /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton>{t("Save goal")}</SubmitButton>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
