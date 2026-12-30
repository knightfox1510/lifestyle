"use client";

import { AddButton } from "@/components/reveal";
import { Sheet } from "@/components/sheet";

import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { COMMON_MARKERS } from "@/modules/medical/labs";
import { addLabResult } from "../actions";
import { useSafeActionState } from "@/lib/use-safe";

export function AddLabForm({ ownerId }: { ownerId: string }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const [marker, setMarker] = useState("");
  const [state, action] = useSafeActionState(addLabResult, null);
  const known = COMMON_MARKERS.find((m) => m.marker.toLowerCase() === marker.trim().toLowerCase());
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <>
    <AddButton label={t("Add a result by hand")} onClick={() => setOpen(true)} />
    <Sheet open={open} onClose={() => setOpen(false)} title={t("Add a result by hand")}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="ownerId" value={ownerId} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("Test")} className="sm:col-span-2">
            <Input name="marker" list="lab-markers" required maxLength={120} value={marker} onChange={(e) => setMarker(e.target.value)} placeholder={t("e.g. Vitamin D (25-OH)")} />
            <datalist id="lab-markers">
              {COMMON_MARKERS.map((m) => (
                <option key={m.marker} value={m.marker} />
              ))}
            </datalist>
          </Field>
          <Field label={t("Date")}>
            <Input type="date" name="test_date" required defaultValue={today} max={today} />
          </Field>
          <Field label={t("Value")}>
            <Input name="value" type="number" step="any" placeholder={t("numeric")} />
          </Field>
          <Field label={t("Unit")}>
            <Input key={`u-${known?.marker}`} name="unit" maxLength={40} defaultValue={known?.unit ?? ""} />
          </Field>
          <Field label={t("Panel")}>
            <Input key={`p-${known?.marker}`} name="panel" maxLength={100} defaultValue={known?.panel ?? ""} placeholder={t("e.g. Lipid profile")} />
          </Field>
          <Field label={t("Ref. low")}>
            <Input key={`l-${known?.marker}`} name="ref_low" type="number" step="any" defaultValue={known?.low ?? ""} />
          </Field>
          <Field label={t("Ref. high")}>
            <Input key={`h-${known?.marker}`} name="ref_high" type="number" step="any" defaultValue={known?.high ?? ""} />
          </Field>
          <Field label={t("Or text result")}>
            <Input name="value_text" maxLength={120} placeholder={t("e.g. Negative")} />
          </Field>
        </div>
        <p className="text-xs text-fg-muted">{t("Use the reference range printed on your report; the suggested ones are typical adult values.")}</p>
        <ActionMessage state={state} />
        <div className="flex gap-2">
          <SubmitButton>{t("Add result")}</SubmitButton>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("Close")}</Button>
        </div>
      </form>
    </Sheet>
    </>
  );
}
