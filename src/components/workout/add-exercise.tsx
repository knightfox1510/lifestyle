"use client";

import { useState } from "react";
import { Button, Input, cx } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import { ExerciseFigure } from "@/components/fitness/exercise-figure";
import { useT } from "@/lib/i18n/client";
import { MUSCLE_LABEL, type Muscle } from "@/modules/body/muscles";
import { EQUIPMENT_LABEL, searchLibrary, type Equipment, type Exercise } from "@/modules/fitness/library";

const GROUPS: [string, Muscle[]][] = [
  ["Back", ["lats", "upper_back", "lower_back", "traps"]], ["Chest", ["chest"]], ["Shoulders", ["shoulders"]], ["Arms", ["biceps", "triceps", "forearms"]],
  ["Legs", ["quads", "hamstrings", "glutes", "calves"]], ["Core", ["abs", "obliques"]],
];
const KIT: Equipment[] = ["machine", "cable", "smith", "dumbbell", "barbell", "bodyweight"];

/** Pick the next exercise while you train: by muscle, by equipment or by name. */
export function AddExercise({ open, onClose, taken, hurts, onAdd, cardio, pending }: { open: boolean; onClose: () => void; taken: string[]; hurts: string[]; onAdd: (e: Exercise) => void; cardio: (e: Exercise, minutes: number) => void; pending: boolean }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [kit, setKit] = useState<Equipment | null>(null);
  const [timed, setTimed] = useState<string | null>(null);
  const muscles = GROUPS.find(([name]) => name === group)?.[1];
  const found = searchLibrary(q, { equipment: kit ? [kit] : null }).filter((e) => (!muscles || muscles.includes(e.muscle)) && !taken.includes(e.id) && !hurts.includes(e.id));
  const chip = (on: boolean, label: string, click: () => void) => <button key={label} type="button" aria-pressed={on} onClick={click} className={cx("h-8 shrink-0 rounded-full px-3 text-[13px]", on ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>{label}</button>;
  // The next one starts from the whole list again.
  const clear = () => { setQ(""); setGroup(null); setKit(null); setTimed(null); };
  return (
    <Sheet open={open} onClose={onClose} title={t("Add exercise")}>
      <div className="space-y-2.5">
        <Input aria-label={t("Add an exercise you did")} placeholder={t("Search exercises")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex flex-wrap gap-1.5">{GROUPS.map(([name]) => chip(group === name, t(name), () => setGroup(group === name ? null : name)))}</div>
        <div className="flex flex-wrap gap-1.5">{KIT.map((k) => chip(kit === k, t(EQUIPMENT_LABEL[k]), () => setKit(kit === k ? null : k)))}</div>
        <ul className="space-y-1.5">
          {found.slice(0, 40).map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => { if (e.unit === "time") setTimed(timed === e.id ? null : e.id); else { onAdd(e); clear(); } }} className="flex w-full items-center gap-2.5 rounded-2xl bg-surface p-2 text-left shadow-[0_0_0_1px_var(--border)]">
                <span className="grid h-11 w-14 shrink-0 place-items-center rounded-lg bg-white/70"><ExerciseFigure id={e.id} pose={e.pose} label="" className="h-10 w-14" /></span>
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold leading-tight">{e.name}</span><span className="block text-[12px] text-fg-muted">{e.unit === "time" ? t("by time") : t(MUSCLE_LABEL[e.muscle])} · {t(EQUIPMENT_LABEL[e.equipment])}</span></span>
                <span aria-hidden className="pr-1 text-xl text-accent">+</span>
              </button>
              {timed === e.id ? <div className="mt-1.5 flex flex-wrap gap-2">{[10, 20, 30, 45].map((m) => <Button key={m} size="sm" variant="secondary" disabled={pending} onClick={() => cardio(e, m)}>{t("{n} min", { n: m })}</Button>)}</div> : null}
            </li>
          ))}
        </ul>
        {!found.length ? <p className="rounded-2xl bg-surface-2 px-3 py-3 text-[14px] text-fg-muted">{t("Nothing matches. Clear a filter.")}</p> : null}
        {found.length > 40 ? <p className="text-[12px] text-fg-muted">{t("{n} more: search or filter to find them.", { n: found.length - 40 })}</p> : null}
      </div>
    </Sheet>
  );
}
