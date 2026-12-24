"use client";

import { useActionState, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toaster";
import { Card, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { CATEGORY_META } from "@/modules/medical/meta";
import { MEDICAL_CATEGORIES, type MedicalCategory, type MedicalEvent } from "@/lib/types";
import { addMedicalEvent, updateMedicalEvent } from "./actions";

/** Adds a timeline entry, or edits one (`event`) — including entries read from papers. */
export function AddEventForm({
  ownerId,
  relatable,
  event,
  onDone,
  bare = false,
}: {
  ownerId: string;
  relatable: { id: string; label: string }[];
  event?: MedicalEvent;
  onDone?: () => void;
  /** Just the form (inside a sheet), without its card. */
  bare?: boolean;
}) {
  const editing = Boolean(event);
  const [open, setOpen] = useState(editing);
  const t = useT();
  const { toast } = useToast();
  const [category, setCategory] = useState<MedicalCategory>(event?.category ?? "illness");
  const [ongoing, setOngoing] = useState(event?.ongoing ?? false);
  // React resets uncontrolled fields after a successful action; reset the controlled one here.
  const [state, action] = useActionState(async (prev: Awaited<ReturnType<typeof addMedicalEvent>> | null, form: FormData) => {
    const result = editing ? await updateMedicalEvent(prev, form) : await addMedicalEvent(prev, form);
    if (result.ok) {
      if (editing) onDone?.();
      else { setOngoing(false); setOpen(false); toast(result.message ?? t("Added.")); }
    }
    return result;
  }, null);
  const today = new Date().toLocaleDateString("en-CA");

  const form = (
      <form action={action} className="space-y-3">
        <input type="hidden" name="ownerId" value={ownerId} />
        {event ? <input type="hidden" name="id" value={event.id} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Type")}>
            <Select name="category" value={category} onChange={(e) => setCategory(e.target.value as MedicalCategory)}>
              {MEDICAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].icon} {t(CATEGORY_META[c].label)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={category === "medication" ? t("Medicine name") : t("What happened")}>
            <Input
              name="title"
              required
              maxLength={200}
              defaultValue={event?.title}
              placeholder={category === "medication" ? t("e.g. Azithromycin 500mg") : t("e.g. Cough and cold")}
            />
          </Field>
          <Field label={t("Start date")}>
            <Input type="date" name="start_date" required defaultValue={event?.start_date ?? today} max={editing ? undefined : today} />
          </Field>
          <Field label={t("End date")}>
            <Input type="date" name="end_date" disabled={ongoing} defaultValue={event?.end_date ?? ""} />
          </Field>
        </div>

        {category === "medication" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("Dose")}>
              <Input name="dosage" maxLength={120} placeholder={t("1 tablet / 5 ml")} defaultValue={event?.dosage ?? ""} />
            </Field>
            <Field label={t("How often")}>
              <Input name="frequency" maxLength={120} placeholder={t("Twice daily after food")} defaultValue={event?.frequency ?? ""} />
            </Field>
            <Field label={t("Taken for")}>
              <Select name="related_event_id" defaultValue={event?.related_event_id ?? ""}>
                <option value="">{t("Not linked")}</option>
                {relatable.filter((r) => r.id !== event?.id).map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </Select>
            </Field>
          </div>
        ) : (
          <Field label={t("Severity")}>
            <Select name="severity" defaultValue={event?.severity ?? ""}>
              <option value="">{t("Not specified")}</option>
              <option value="mild">{t("Mild")}</option>
              <option value="moderate">{t("Moderate")}</option>
              <option value="severe">{t("Severe")}</option>
            </Select>
          </Field>
        )}

        <Field label={t("Notes")}>
          <Textarea name="details" maxLength={4000} placeholder={t("Symptoms, doctor, hospital, what helped…")} defaultValue={event?.details ?? ""} />
        </Field>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Checkbox name="ongoing" label={t("Still ongoing")} checked={ongoing} onChange={(e) => setOngoing(e.target.checked)} />
          <Checkbox name="include_in_ai" label={t("Use in AI suggestions")} defaultChecked={event?.include_in_ai ?? true} />
        </div>
        <ActionMessage state={state} />
        <div className="flex gap-2">
          <SubmitButton>{editing ? t("Save changes") : t("Add entry")}</SubmitButton>
          <button type="button" onClick={() => (editing ? onDone?.() : setOpen(false))} className="rounded-xl px-4 text-sm text-fg-muted hover:bg-surface-2">
            {t("Close")}
          </button>
        </div>
      </form>
  );
  if (editing) return bare ? form : <Card>{form}</Card>;
  // Adding: the button stays on the page; the form opens in a sheet (bottom on phones, centred on wider screens).
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-dashed border-border px-4 py-3 text-left text-sm text-fg-muted hover:bg-surface"
      >
        {t("+ Add to timeline: a cold, surgery, medicine taken, allergy, test result…")}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Add to your timeline")}>{form}</Sheet>
    </>
  );
}
