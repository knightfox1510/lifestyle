"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button, Card, Checkbox, Field, Input, Select, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useToast, haptic } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { addEntry, addJar } from "@/app/(app)/jars/actions";
import { QUICK_ADD, formatMoney } from "@/modules/jars/logic";
import type { ActionResult } from "@/lib/types";

/** One-tap deposits, plus a custom amount and taking money out. */
export function QuickAdd({ jarId, currency, locale, funded }: { jarId: string; currency: string; locale: string; funded: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState("");
  const [dir, setDir] = useState<"in" | "out">("in");

  function put(a: number | string, direction: "in" | "out") {
    start(async () => {
      const r = await addEntry(jarId, { amount: a, direction });
      if (r.error) return void toast(r.error, { tone: "error" });
      haptic(10);
      setAmount("");
      toast(direction === "in" ? t("Added {amount}", { amount: formatMoney(Number(a), currency, locale) }) : t("Took out {amount}", { amount: formatMoney(Number(a), currency, locale) }));
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {QUICK_ADD.map((n, i) => (
          <button
            key={n}
            disabled={pending || funded}
            onClick={() => put(n, "in")}
            className={cx("pressable h-11 flex-1 rounded-full text-[14px] font-semibold tabular disabled:opacity-50", i === 2 ? "bg-fg text-bg" : "bg-surface-2")}
          >
            +{new Intl.NumberFormat(locale).format(n)}
          </button>
        ))}
      </div>
      {custom ? (
        <form onSubmit={(e) => { e.preventDefault(); put(amount, dir); }} className="flex gap-2">
          <Select value={dir} onChange={(e) => setDir(e.target.value as "in" | "out")} aria-label={t("Put in or take out")} className="!w-auto">
            <option value="in">{t("Put in")}</option>
            <option value="out">{t("Take out")}</option>
          </Select>
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={t("Amount")} aria-label={t("Amount")} required />
          <Button type="submit" pending={pending}>{t("Save")}</Button>
        </form>
      ) : (
        <button onClick={() => setCustom(true)} className="text-[13px] text-fg-muted hover:text-fg">{t("Another amount, or take some out")}</button>
      )}
    </div>
  );
}

/** A new jar: what for, how much, by when, and whether it is for you or for both of you. */
export function AddJarForm({ canShare, goals }: { canShare: boolean; goals: { id: string; title: string }[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (prev: ActionResult | null, form: FormData) => addJar(prev, form), null);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border px-4 py-3.5 text-left text-[15px] text-fg-muted hover:bg-surface">
        <Plus className="size-4" aria-hidden /> {t("Add a jar")}
      </button>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("What are you saving for?")} className="sm:col-span-3"><Input name="name" required maxLength={80} placeholder={t("Goa trip in March")} autoFocus /></Field>
        <Field label={t("Emoji")}><Input name="emoji" maxLength={8} placeholder="🏖️" /></Field>
        <Field label={t("Target amount")} className="sm:col-span-2"><Input name="target" required inputMode="decimal" placeholder="60000" /></Field>
        <Field label={t("Fill it by")} className="sm:col-span-2"><Input name="target_date" type="date" /></Field>
        {goals.length ? (
          <Field label={t("For goal")} className="sm:col-span-4">
            <Select name="goal_id" defaultValue="">
              <option value="">{t("No goal")}</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </Select>
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
          {canShare ? <Checkbox name="scope" value="household" label={t("A shared jar (we both see it and add to it)")} /> : null}
          <SubmitButton>{t("Save jar")}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-fg-muted hover:text-fg">{t("Cancel")}</button>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
