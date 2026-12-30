"use client";

import { useState } from "react";
import { Check, Plus, Star, Trash2 } from "lucide-react";
import { Button, Card, Checkbox, Field, Input, Select, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { useToast, haptic } from "@/components/toaster";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";
import { addItem, deleteItem, finishItem, logPages, rateItem, reopenItem, startItem } from "@/app/(app)/library/actions";
import { KINDS } from "@/modules/library/logic";
import type { ActionResult } from "@/lib/types";
import { useSafeTransition, useSafeActionState } from "@/lib/use-safe";

export type ReadingRow = { id: string; title: string; author: string | null; emoji: string; unit: "pages" | "lessons"; page: number; total: number | null; pct: number | null; pace: number; eta: string | null; goalTitle: string | null };

/** Five stars: tap to rate, tap the same one again to clear. */
export function Stars({ value, onChange, disabled }: { value: number | null; onChange: (n: number | null) => void; disabled?: boolean }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t("Rating")} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} role="radio" aria-checked={value === n} aria-label={t("{n} stars", { n })} disabled={disabled} onClick={() => onChange(value === n ? null : n)} className="pressable grid size-8 place-items-center rounded-full">
          <Star className={cx("size-5", value !== null && n <= value ? "fill-[var(--sun)] text-[var(--sun)]" : "text-fg-muted")} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/** What you're reading now: progress, quick page logging, and finishing with a rating. */
export function ReadingCard({ row, canWrite, etaText }: { row: ReadingRow; canWrite: boolean; etaText: string | null }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [page, setPage] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [confetti, setConfetti] = useState(0);

  function log(change: { add: number } | { to: number }) {
    start(async () => {
      const r = await logPages(row.id, change);
      if (r.error) return void toast(r.error, { tone: "error" });
      haptic(10);
      setPage("");
      if (r.finished) {
        haptic([15, 60, 15]);
        setConfetti((n) => n + 1);
        setTimeout(() => setConfetti(0), 2400);
        toast(t("Finished: {title}", { title: row.title }));
      }
    });
  }

  return (
    <Card className="space-y-3">
      {confetti ? <Confetti seed={`book${row.id}${confetti}`} /> : null}
      <div className="flex items-start gap-3">
        <span className="text-[26px] leading-none" aria-hidden>{row.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold">{row.title}</p>
          <p className="truncate text-[13px] text-fg-muted">{[row.author, row.goalTitle].filter(Boolean).join(" · ")}</p>
        </div>
        {row.pct !== null ? <span className="text-[20px] font-semibold tabular">{row.pct}%</span> : null}
      </div>
      {row.total ? (
        <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={row.page} aria-valuemin={0} aria-valuemax={row.total} aria-label={t("Reading progress")}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${row.pct ?? 0}%` }} />
        </div>
      ) : null}
      <p className="text-[13px] text-fg-muted tabular">
        {row.total ? t("{page} of {total} {unit}", { page: row.page, total: row.total, unit: t(row.unit) }) : t("{page} {unit} in", { page: row.page, unit: t(row.unit) })}
        {row.pace ? ` · ${t("{n} a day", { n: row.pace })}` : ""}
        {etaText ? ` · ${t("done around {date}", { date: etaText })}` : ""}
      </p>
      {canWrite ? (
        finishing ? (
          <div className="flex flex-wrap items-center gap-3">
            <Stars value={rating} onChange={setRating} />
            <Button pending={pending} onClick={() => start(async () => { const r = await finishItem(row.id, rating); if (r.error) toast(r.error, { tone: "error" }); else { haptic([15, 60, 15]); toast(t("Finished: {title}", { title: row.title })); } })}><Check className="size-4" aria-hidden /> {t("Finish")}</Button>
            <button onClick={() => setFinishing(false)} className="text-sm text-fg-muted hover:text-fg">{t("Cancel")}</button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              {[10, 25].map((n) => (
                <button key={n} disabled={pending} onClick={() => log({ add: n })} className="pressable h-10 flex-1 rounded-full bg-surface-2 text-[14px] font-semibold tabular disabled:opacity-50">+{n}</button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); log({ to: Number(page) }); }} className="flex flex-[1.6] gap-2">
                <Input value={page} onChange={(e) => setPage(e.target.value)} inputMode="numeric" placeholder={t("Now on…")} aria-label={t("The {unit} you're on", { unit: t(row.unit) })} className="!h-10" />
                <Button type="submit" size="sm" pending={pending} disabled={!page}>{t("Set")}</Button>
              </form>
            </div>
            <button onClick={() => setFinishing(true)} className="text-[13px] text-fg-muted hover:text-fg">{t("Mark as finished")}</button>
          </div>
        )
      ) : null}
    </Card>
  );
}

/** A queued item: start it, or drop it. */
export function WantRow({ id, title, author, emoji, canWrite, canDelete, total, unit }: { id: string; title: string; author: string | null; emoji: string; canWrite: boolean; canDelete: boolean; total: number | null; unit: string }) {
  const t = useT();
  const { toast } = useToast();
  const [, start] = useSafeTransition();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5">
      <span className="text-[20px]" aria-hidden>{emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{title}</p>
        <p className="truncate text-[12px] text-fg-muted">{[author, total ? `${total} ${t(unit)}` : null].filter(Boolean).join(" · ")}</p>
      </div>
      {canWrite ? <Button size="sm" variant="secondary" onClick={() => start(async () => { const r = await startItem(id); if (r.error) toast(r.error, { tone: "error" }); else haptic(10); })}>{t("Start")}</Button> : null}
      {canDelete ? (
        <button aria-label={t("Delete")} onClick={() => start(async () => { const r = await deleteItem(id); if (r.error) toast(r.error, { tone: "error" }); })} className="pressable grid size-8 place-items-center rounded-full text-fg-muted hover:bg-surface-2"><Trash2 className="size-4" aria-hidden /></button>
      ) : null}
    </div>
  );
}

/** A finished item with its rating (editable) and a way back if you weren't done. */
export function DoneRow({ id, title, author, emoji, rating, finished, canWrite }: { id: string; title: string; author: string | null; emoji: string; rating: number | null; finished: string; canWrite: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [, start] = useSafeTransition();
  const [r, setR] = useState(rating);
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="pt-0.5 text-[20px]" aria-hidden>{emoji}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px]">{title}</p>
        <p className="truncate text-[12px] text-fg-muted">{[author, finished].filter(Boolean).join(" · ")}</p>
        <div className="-ml-1.5 mt-0.5"><Stars value={r} disabled={!canWrite} onChange={(n) => { setR(n); start(async () => { await rateItem(id, n); }); }} /></div>
      </div>
      {canWrite ? <button onClick={() => start(async () => { const r = await reopenItem(id); if (r.error) toast(r.error, { tone: "error" }); })} className="shrink-0 pt-1 text-[12px] text-fg-muted hover:text-fg">{t("Not done")}</button> : null}
    </div>
  );
}

export function AddItemForm({ goals }: { goals: { id: string; title: string }[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action] = useSafeActionState(async (prev: ActionResult | null, form: FormData) => addItem(prev, form), null);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="pressable flex w-full items-center gap-2 rounded-[20px] border border-dashed border-border px-4 py-3.5 text-left text-[15px] text-fg-muted hover:bg-surface">
        <Plus className="size-4" aria-hidden /> {t("Add a book, course or article")}
      </button>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("Title")} className="sm:col-span-3"><Input name="title" required maxLength={160} placeholder={t("Deep Work")} autoFocus /></Field>
        <Field label={t("Kind")}>
          <Select name="kind" defaultValue="book">
            {KINDS.map((k) => <option key={k.key} value={k.key}>{k.emoji} {t(k.label)}</option>)}
          </Select>
        </Field>
        <Field label={t("Author or source")} className="sm:col-span-2"><Input name="author" maxLength={120} placeholder="Cal Newport" /></Field>
        <Field label={t("Length (pages or lessons)")}><Input name="total_pages" inputMode="numeric" placeholder="300" /></Field>
        {goals.length ? (
          <Field label={t("For goal")}>
            <Select name="goal_id" defaultValue="">
              <option value="">{t("No goal")}</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </Select>
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-4 sm:col-span-4">
          <Checkbox name="start" label={t("I'm starting it now")} />
          <SubmitButton>{t("Save")}</SubmitButton>
          <button type="button" onClick={() => setOpen(false)} className="text-sm text-fg-muted hover:text-fg">{t("Close")}</button>
          <ActionMessage state={state} />
        </div>
      </form>
    </Card>
  );
}
