"use client";


import { Field, Input } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { connectCalendar } from "./actions";
import { useSafeActionState } from "@/lib/use-safe";

export function ConnectForm({ connected }: { connected: boolean }) {
  const [state, action] = useSafeActionState(connectCalendar, null);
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
