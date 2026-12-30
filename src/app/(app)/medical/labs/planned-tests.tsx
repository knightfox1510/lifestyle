"use client";

import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { AddButton } from "@/components/reveal";
import { ItemMenu } from "@/components/item-menu";
import { Sheet } from "@/components/sheet";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { TEST_KINDS, TEST_KIND_META, type PlannedTest, type TestKind } from "@/modules/medical/planned";
import { deletePlannedTest, markPlannedTestDone, savePlannedTest } from "../actions";
import { MenuDelete } from "../record-actions";
import { useSafeTransition, useSafeActionState } from "@/lib/use-safe";

type Preset = Partial<Pick<PlannedTest, "title" | "kind" | "due_on" | "repeat_months" | "fasting">>;

function PlannedTestForm({ ownerId, test, preset, today, onDone }: { ownerId: string; test?: PlannedTest; preset?: Preset; today: string; onDone: () => void }) {
  const t = useT();
  const v = { ...preset, ...test };
  const [kind, setKind] = useState<TestKind>(v.kind ?? "blood");
  const [state, action] = useSafeActionState(async (prev: Awaited<ReturnType<typeof savePlannedTest>> | null, form: FormData) => {
    const r = await savePlannedTest(prev, form);
    if (r.ok) onDone();
    return r;
  }, null);
  return (
    <form action={action} className="grid w-full gap-3 sm:grid-cols-2">
      <input type="hidden" name="ownerId" value={ownerId} />
      <input type="hidden" name="id" value={test?.id ?? ""} />
      <Field label={t("Test")} className="sm:col-span-2">
        <Input name="title" required maxLength={200} defaultValue={v.title ?? ""} placeholder={t("e.g. HbA1c, thyroid, lipid profile, CBC")} autoFocus={!test} />
      </Field>
      <Field label={t("Kind")}>
        <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as TestKind)}>
          {TEST_KINDS.map((k) => <option key={k} value={k}>{TEST_KIND_META[k].icon} {t(TEST_KIND_META[k].label)}</option>)}
        </Select>
      </Field>
      <Field label={t("Date")}>
        <Input type="date" name="due_on" required min={test ? undefined : today} defaultValue={v.due_on ?? today} />
      </Field>
      <Field label={t("Time (optional)")}>
        <Input type="time" name="due_time" defaultValue={test?.due_time ?? ""} />
      </Field>
      <Field label={t("Where (optional)")}>
        <Input name="place" maxLength={200} defaultValue={test?.place ?? ""} placeholder={t("Lab, clinic or home collection")} />
      </Field>
      <Field label={t("Repeat")}>
        <Select name="repeat_months" defaultValue={String(v.repeat_months ?? "")}>
          <option value="">{t("Just once")}</option>
          {[1, 2, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m === 1 ? t("Every month") : m === 12 ? t("Every year") : t("Every {n} months", { n: m })}</option>)}
        </Select>
      </Field>
      <div className="flex items-end">
        <Checkbox name="fasting" defaultChecked={v.fasting ?? false} label={t("Needs fasting")} hint={t("The day-before reminder says when to stop eating")} />
      </div>
      <Field label={t("Notes (optional)")} className="sm:col-span-2">
        <Textarea name="notes" maxLength={1000} defaultValue={test?.notes ?? ""} className="min-h-14" placeholder={t("e.g. ordered by Dr Mehta; carry the last report")} />
      </Field>
      <div className="sm:col-span-2"><ActionMessage state={state} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <SubmitButton>{test ? t("Save") : t("Plan test")}</SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone}>{t("Cancel")}</Button>
      </div>
    </form>
  );
}

/** "Plan a test": a sheet with the form; a preset fills it from a suggested re-check. */
export function PlanTestButton({ ownerId, today, preset, label, small }: { ownerId: string; today: string; preset?: Preset; label?: string; small?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  const show = () => { setKey((k) => k + 1); setOpen(true); };
  return (
    <>
      {small ? <Button type="button" size="sm" variant="ghost" onClick={show}>{label ?? t("Plan it")}</Button> : <AddButton label={label ?? t("Plan a test")} onClick={show} />}
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Plan a test")}>
        <PlannedTestForm key={key} ownerId={ownerId} preset={preset} today={today} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

/** Done (rolls a repeating test forward), edit, remove. */
export function PlannedTestActions({ test, ownerId, today, canDelete }: { test: PlannedTest; ownerId: string; today: string; canDelete: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useSafeTransition();
  return (
    <span className="flex items-center gap-1">
      <Button type="button" size="sm" variant="ghost" pending={pending} onClick={() => start(async () => {
        const r = await markPlannedTestDone(test.id, ownerId);
        toast(r.error ?? r.message ?? t("Done"), r.error ? { tone: "error" } : { kind: "save" });
      })}><Check className="size-4" aria-hidden /> {t("Done")}</Button>
      <ItemMenu label={test.title}>
        <button type="button" onClick={() => setEditing(true)}><Pencil className="size-4" aria-hidden /> {t("Edit or reschedule")}</button>
        {canDelete ? <MenuDelete what={test.title} onDelete={() => deletePlannedTest(test.id, ownerId)} /> : null}
      </ItemMenu>
      <Sheet open={editing} onClose={() => setEditing(false)} title={t("Edit {what}", { what: test.title })}>
        <PlannedTestForm ownerId={ownerId} test={test} today={today} onDone={() => setEditing(false)} />
      </Sheet>
    </span>
  );
}
