"use client";

import { useRef } from "react";
import { Input } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useT } from "@/lib/i18n/client";
import { addTask } from "@/app/(app)/plan/tasks-actions";
import { useSafeActionState } from "@/lib/use-safe";

/** Plan a task for a day ahead, from that day's view. */
export function PlanForDay({ date }: { date: string }) {
  const t = useT();
  const ref = useRef<HTMLFormElement>(null);
  const [state, action] = useSafeActionState(async (prev: Awaited<ReturnType<typeof addTask>> | null, form: FormData) => {
    const r = await addTask(prev, form);
    if (r.ok) ref.current?.reset();
    return r;
  }, null);
  return (
    <form ref={ref} action={action} className="space-y-1.5 pt-1">
      <input type="hidden" name="planned_date" value={date} />
      <div className="flex gap-2">
        <Input name="title" required maxLength={160} placeholder={t("Plan something for this day")} aria-label={t("Plan something for this day")} className="flex-1" />
        <Input name="est_minutes" type="number" min={5} max={480} defaultValue={25} aria-label={t("Minutes")} className="w-20" />
        <SubmitButton>{t("Add")}</SubmitButton>
      </div>
      <ActionMessage state={state} />
    </form>
  );
}
