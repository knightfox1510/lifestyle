"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Button, Input, Select, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { Sheet } from "@/components/sheet";
import { useT } from "@/lib/i18n/client";
import { STEP_KINDS, stepKey, type Part, type Step, type StepKind } from "@/modules/routines";
import { addRoutineFromTemplate, deleteRoutine, saveRoutine } from "@/app/(app)/routines/actions";
import type { Routine } from "@/lib/routines";
import { useSafeTransition } from "@/lib/use-safe";

const KIND_LABEL: Record<StepKind, string> = { water: "Water", supplements: "Supplements due", weight: "Weigh in", timer: "Timer", habit: "A habit", checkin: "Check-in", note: "Note for the day", custom: "Anything else" };

/** Add a routine from a template. */
export function AddRoutine({ has }: { has: string[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const add = (w: "morning" | "evening") => start(async () => { const r = await addRoutineFromTemplate(w); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : { kind: "habit" }); router.refresh(); });
  return (
    <div className="grid grid-cols-2 gap-2">
      {(["morning", "evening"] as const).map((w) => (
        <button key={w} type="button" disabled={pending} onClick={() => add(w)} className="pressable rounded-[20px] bg-surface p-4 text-left shadow-[0_0_0_1px_var(--border)]">
          <span className="text-[26px]" aria-hidden>{w === "morning" ? "🌅" : "🌙"}</span>
          <span className="mt-1 block text-[15px] font-semibold">{w === "morning" ? t("Add a morning routine") : t("Add an evening routine")}</span>
          <span className="block text-[12px] text-fg-muted">{has.includes(w) ? t("Another one") : w === "morning" ? t("Water, supplements, weigh-in, stretch") : t("Supplements, a note, check-in")}</span>
        </button>
      ))}
    </div>
  );
}

/** Edit a routine: name, when, and its steps (add, reorder, remove). */
export function EditRoutine({ routine, habits }: { routine: Routine; habits: { id: string; name: string }[] }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [name, setName] = useState(routine.name);
  const [part, setPart] = useState<Part>(routine.part);
  const [steps, setSteps] = useState<Step[]>(routine.steps);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<StepKind>("custom");
  const move = (i: number, d: number) => setSteps((s) => { const c = [...s]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
  const add = () => {
    const habit = habits[0];
    const label = kind === "habit" ? habit?.name ?? t("A habit") : t(KIND_LABEL[kind]);
    setSteps((s) => [...s, { key: stepKey(kind, s.map((x) => x.key)), kind, label, ...(kind === "water" ? { ml: 250 } : {}), ...(kind === "timer" ? { minutes: 5 } : {}), ...(kind === "habit" && habit ? { habitId: habit.id } : {}) }]);
  };
  const edit = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  return (
    <>
    {/* One small button on the routine's card; the editor opens in a sheet instead of a link under every routine. */}
    <button type="button" onClick={() => setOpen(true)} aria-label={t("Edit {what}", { what: routine.name })} className="pressable grid size-9 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg"><Pencil className="size-4" aria-hidden /></button>
    <Sheet open={open} onClose={() => setOpen(false)} title={t("Edit {what}", { what: routine.name })}>
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label={t("Name")} />
          <Select value={part} onChange={(e) => setPart(e.target.value as Part)} aria-label={t("When")}>
            <option value="morning">{t("Morning")}</option>
            <option value="evening">{t("Evening")}</option>
            <option value="any">{t("Any time")}</option>
          </Select>
        </div>
        <ol className="space-y-1.5">
          {steps.map((s, i) => (
            <li key={s.key} className="flex items-center gap-1.5 rounded-xl bg-surface-2 px-2 py-1.5">
              <Input value={s.label} onChange={(e) => edit(i, { label: e.target.value })} maxLength={80} aria-label={t("Step")} className="!h-9 flex-1 !bg-transparent" />
              {s.kind === "water" ? <Input type="number" min={50} max={1500} step={50} value={s.ml ?? 250} onChange={(e) => edit(i, { ml: Number(e.target.value) })} aria-label="ml" className="!h-9 w-20" /> : null}
              {s.kind === "timer" ? <Input type="number" min={1} max={60} value={s.minutes ?? 5} onChange={(e) => edit(i, { minutes: Number(e.target.value) })} aria-label={t("Minutes")} className="!h-9 w-16" /> : null}
              {s.kind === "habit" && habits.length ? (
                <Select value={s.habitId ?? ""} onChange={(e) => edit(i, { habitId: e.target.value, label: habits.find((h) => h.id === e.target.value)?.name ?? s.label })} aria-label={t("Habit")} className="!h-9 w-32">{habits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
              ) : null}
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move up")} className="grid size-8 place-items-center rounded-full disabled:opacity-30"><ArrowUp className="size-4" aria-hidden /></button>
              <button type="button" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={t("Move down")} className="grid size-8 place-items-center rounded-full disabled:opacity-30"><ArrowDown className="size-4" aria-hidden /></button>
              <button type="button" onClick={() => setSteps((x) => x.filter((_, k) => k !== i))} aria-label={t("Remove")} className="grid size-8 place-items-center rounded-full text-fg-muted hover:text-danger"><Trash2 className="size-4" aria-hidden /></button>
            </li>
          ))}
        </ol>
        <div className={cx("flex gap-2", steps.length >= 12 && "opacity-50")}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as StepKind)} aria-label={t("Step type")} className="flex-1">
            {STEP_KINDS.filter((k) => k !== "habit" || habits.length).map((k) => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}
          </Select>
          <Button variant="secondary" disabled={steps.length >= 12} onClick={add}>{t("Add step")}</Button>
        </div>
        <div className="flex gap-2">
          <Button pending={pending} onClick={() => start(async () => { const r = await saveRoutine(routine.id, { name, part, emoji: routine.emoji, steps }); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) { setOpen(false); router.refresh(); } })}>{t("Save")}</Button>
          <Button variant="ghost" onClick={() => start(async () => { const r = await deleteRoutine(routine.id); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : { kind: "delete" }); if (!r.error) router.refresh(); })}>{t("Delete routine")}</Button>
        </div>
      </div>
    </Sheet>
    </>
  );
}
