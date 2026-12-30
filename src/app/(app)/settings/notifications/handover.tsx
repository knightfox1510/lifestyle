"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { setAlarmHandover } from "./actions";
import { SettingsText } from "@/components/settings-text";
import { useSafeTransition } from "@/lib/use-safe";

/** "Hand my alarms to…": while unwell, medicine alarms also ring on a family member's phone until a date. */
export function AlarmHandover({ carers, current, until, today, maxDate }: { carers: { id: string; name: string }[]; current: string | null; until: string | null; today: string; maxDate: string }) {
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [to, setTo] = useState(current ?? carers[0]?.id ?? "");
  const [date, setDate] = useState(until ?? today);
  const active = Boolean(current && until && until >= today);
  const run = (who: string | null) => start(async () => {
    const r = await setAlarmHandover(who, who ? date : null);
    toast(r.error ?? r.message ?? "Saved.", r.error ? { tone: "error" } : { kind: "save" });
  });
  if (!carers.length) {
    return <p className="text-sm text-fg-muted"><SettingsText text="Give a family member edit access to your Medicines in Settings → Sharing, and they can take over your alarms when you're unwell." /></p>;
  }
  return (
    <div className="space-y-3">
      {active ? <p className="text-sm font-medium">Now ringing on {carers.find((c) => c.id === current)?.name ?? "their"}&apos;s phone too, until {until}.</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Hand to">
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            {carers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Until">
          <Input type="date" value={date} min={today} max={maxDate} onChange={(e) => setDate(e.target.value || today)} />
        </Field>
        <div className="flex items-end gap-2">
          <Button type="button" pending={pending} onClick={() => run(to)}>{active ? "Update" : "Hand over"}</Button>
          {active ? <Button type="button" variant="ghost" onClick={() => run(null)}>Stop</Button> : null}
        </div>
      </div>
      <p className="text-xs text-fg-muted">They need the Daybeat Android app with alarms on. Your phone keeps ringing too. Taken on their phone logs the dose for you.</p>
    </div>
  );
}
