"use client";


import { Card, Field, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useT } from "@/lib/i18n/client";
import { saveReflection } from "@/app/(app)/plan/review-actions";
import type { ActionResult } from "@/lib/types";
import { useSafeActionState } from "@/lib/use-safe";

/** One win, and what comes next. Saved per week; leaving both empty clears it. */
export function ReflectionForm({ week, win, nextFocus, canWrite }: { week: string; win: string; nextFocus: string; canWrite: boolean }) {
  const t = useT();
  const [state, action] = useSafeActionState(async (prev: ActionResult | null, form: FormData) => saveReflection(prev, form), null);
  return (
    <Card className="space-y-3">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{t("Your reflection")}</h2>
      <form action={action} className="space-y-3">
        <input type="hidden" name="week" value={week} />
        <Field label={t("One win from this week")}>
          <Textarea name="win" rows={2} maxLength={500} defaultValue={win} readOnly={!canWrite} placeholder={t("Finished the first draft")} />
        </Field>
        <Field label={t("What comes next")}>
          <Textarea name="next_focus" rows={2} maxLength={500} defaultValue={nextFocus} readOnly={!canWrite} placeholder={t("Send it for review on Tuesday")} />
        </Field>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton>{t("Save reflection")}</SubmitButton>
            <ActionMessage state={state} />
          </div>
        ) : null}
      </form>
    </Card>
  );
}
