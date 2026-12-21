"use client";

import { useActionState } from "react";
import { Field, Input } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { connectCalendar } from "./actions";

export function ConnectForm({ connected }: { connected: boolean }) {
  const [state, action] = useActionState(connectCalendar, null);
  return (
    <form action={action} className="space-y-3">
      <Field label={connected ? "Replace the link" : "Calendar ICS link"}>
        <Input name="url" type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://outlook.office365.com/owa/calendar/…/calendar.ics" required />
      </Field>
      <SubmitButton size="sm" pendingText="Checking…">{connected ? "Replace link" : "Connect calendar"}</SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
