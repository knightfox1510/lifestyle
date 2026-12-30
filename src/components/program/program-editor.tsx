"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { Button, Input, cx } from "@/components/ui";
import { Stepper } from "./stepper";
import { saveDay } from "@/app/(app)/body/plan/program-actions";
import { EXERCISE_BY_ID, LIBRARY } from "@/modules/fitness/library";
import { isHold } from "@/modules/fitness/workout";
import { clockText, totalSeconds, type Routine } from "@/modules/fitness/circuit";
import { repChoices, type DayExercise } from "@/modules/recomp/program";
import type { PlanDay } from "@/modules/recomp/plan";
import { useSafeTransition } from "@/lib/use-safe";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type Draft = { exercises: DayExercise[]; circuits: string[] };
const draftOf = (d: PlanDay): Draft => ({ exercises: (d.exercises ?? []).map(({ id, sets, reps }) => ({ id, sets, reps })), circuits: d.circuits ?? [] });

/** Change each weekday's exercises, sets, reps and cardio routines. Unsaved days are marked and kept while you look around. */
export function ProgramEditor({ week, routines, start }: { week: PlanDay[]; routines: Routine[]; start: number }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, run] = useSafeTransition();
  const [dow, setDow] = useState(start);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [adding, setAdding] = useState("");
  const [swapping, setSwapping] = useState<string | null>(null);
  const day = week[dow];
  const draft = drafts[dow] ?? draftOf(day);
  const dirty = (i: number) => Boolean(drafts[i]) && JSON.stringify(drafts[i]) !== JSON.stringify(draftOf(week[i]));
  // The routine screen is another page: say so before unsaved changes are left behind.
  const leave = (e: { preventDefault: () => void }) => { if (week.some((_, i) => dirty(i)) && !window.confirm(t("Leave without saving your changes?"))) e.preventDefault(); };
  const set = (patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [dow]: { ...draft, ...patch } }));
  const list = draft.exercises;
  const change = (at: number, patch: Partial<DayExercise>) => set({ exercises: list.map((x, i) => (i === at ? { ...x, ...patch } : x)) });
  const move = (at: number, by: number) => {
    const next = [...list];
    const [x] = next.splice(at, 1);
    next.splice(at + by, 0, x);
    set({ exercises: next });
  };
  const words = adding.toLowerCase().split(/\s+/).filter(Boolean);
  const found = adding.trim().length > 1 ? LIBRARY.filter((e) => e.unit === "reps" && !list.some((x) => x.id === e.id) && words.every((w) => e.name.toLowerCase().includes(w))).slice(0, 8) : [];
  const pick = (id: string) => {
    if (swapping) set({ exercises: list.map((x) => (x.id === swapping ? { ...x, id, reps: isHold(EXERCISE_BY_ID.get(id)!.name) ? "30–45 s" : "8–12" } : x)) });
    else set({ exercises: [...list, { id, sets: 3, reps: isHold(EXERCISE_BY_ID.get(id)!.name) ? "30–45 s" : "8–12" }] });
    setSwapping(null);
    setAdding("");
  };
  const icon = "grid size-9 place-items-center rounded-full text-fg-muted disabled:opacity-30";

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={t("Weekday")} className="flex flex-wrap gap-1.5">
        {DAYS.map((name, i) => (
          <button key={name} type="button" role="tab" aria-selected={i === dow} onClick={() => { setDow(i); setSwapping(null); setAdding(""); }} className={cx("rounded-full px-3 py-1.5 text-[13px]", i === dow ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>
            {t(name)}{dirty(i) ? <span aria-label={t("not saved")}> •</span> : null}
          </button>
        ))}
      </div>
      <p className="px-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t(day.title)}</p>

      {list.map((x, i) => {
        const name = EXERCISE_BY_ID.get(x.id)?.name ?? x.id;
        const choices = repChoices(name, x.reps);
        const at = choices.indexOf(x.reps);
        return (
          <section key={x.id} aria-label={name} className="rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]">
            <div className="flex items-center gap-1">
              <b className="min-w-0 flex-1 text-[15px]">{name}</b>
              <button type="button" className={icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move {x} up", { x: name })}><ArrowUp className="size-4" aria-hidden /></button>
              <button type="button" className={icon} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={t("Move {x} down", { x: name })}><ArrowDown className="size-4" aria-hidden /></button>
              <button type="button" className={icon} onClick={() => set({ exercises: list.filter((_, k) => k !== i) })} aria-label={t("Remove {x}", { x: name })}><X className="size-4" aria-hidden /></button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-fg-muted">
              <span className="flex items-center gap-1.5">{t("Sets")}<Stepper label={t("Sets of {x}", { x: name })} value={String(x.sets)} onLess={() => change(i, { sets: Math.max(1, x.sets - 1) })} onMore={() => change(i, { sets: Math.min(8, x.sets + 1) })} /></span>
              <span className="flex items-center gap-1.5">{t("Reps")}<Stepper label={t("Reps of {x}", { x: name })} value={x.reps} onLess={() => change(i, { reps: choices[Math.max(0, at - 1)] })} onMore={() => change(i, { reps: choices[Math.min(choices.length - 1, at + 1)] })} /></span>
              <button type="button" onClick={() => { setSwapping(swapping === x.id ? null : x.id); setAdding(""); }} aria-pressed={swapping === x.id} className="underline">{t("Replace")}</button>
            </div>
          </section>
        );
      })}

      <section className="rounded-[18px] border border-dashed border-border p-3">
        {swapping ? <p className="mb-1.5 text-[12.5px]">{t("Replacing {x}. Search for the new one.", { x: EXERCISE_BY_ID.get(swapping)?.name ?? "" })}</p> : null}
        <Input aria-label={t("Add exercise")} placeholder={swapping ? t("Search exercises") : t("Add exercise")} value={adding} onChange={(e) => setAdding(e.target.value)} />
        {found.length ? (
          <ul className="mt-2 space-y-1.5">
            {found.map((e) => <li key={e.id}><button type="button" onClick={() => pick(e.id)} className="w-full rounded-xl bg-surface-2 px-3 py-2 text-left text-[13.5px]">{e.name}</button></li>)}
          </ul>
        ) : null}
      </section>

      <section className="space-y-2 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]">
        <h3 className="text-[13px] font-semibold">{t("Cardio routines this day")}</h3>
        {routines.filter((r) => draft.circuits.includes(r.id)).map((r) => (
          <div key={r.id} className="flex items-center gap-2 text-[14px]">
            <span className="min-w-0 flex-1">{r.name} <span className="text-fg-muted">· {clockText(totalSeconds(r))}</span></span>
            <Link onNavigate={leave} href={`/body/plan/routine?id=${r.id}`} className="text-[12.5px] underline">{t("Edit")}</Link>
            <button type="button" className={icon} onClick={() => set({ circuits: draft.circuits.filter((id) => id !== r.id) })} aria-label={t("Remove {x}", { x: r.name })}><X className="size-4" aria-hidden /></button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {routines.filter((r) => !draft.circuits.includes(r.id)).map((r) => <button key={r.id} type="button" onClick={() => set({ circuits: [...draft.circuits, r.id] })} className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">+ {r.name}</button>)}
          <Link onNavigate={leave} href={`/body/plan/routine?day=${dow}`} className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">+ {t("New routine")}</Link>
        </div>
      </section>

      <Button className="w-full" disabled={pending || !dirty(dow)} onClick={() => run(async () => {
        try {
          const r = await saveDay(dow, draft);
          toast(t(r.error ?? r.message ?? "Saved."), r.error ? { tone: "error" } : undefined);
          // Keep the draft on screen until the fresh plan arrives, so nothing flickers back.
          if (!r.error) router.refresh();
        } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
      })}>{t("Save {day}", { day: t(DAYS[dow]) })}</Button>
      <p className="px-1 text-center text-[12px] text-fg-muted">{t("Changes repeat every week.")}</p>
    </div>
  );
}
