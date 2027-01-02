"use client";

import { Show3D } from "@/components/fitness/exercise-3d";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, Search } from "lucide-react";
import { Button, Field, Input, cx } from "@/components/ui";
import { ActionMessage, SubmitButton } from "@/components/form-status";
import { Sheet } from "@/components/sheet";
import { AddButton } from "@/components/reveal";
import { useT } from "@/lib/i18n/client";
import { ExerciseFigure, ExerciseMotion } from "@/components/fitness/exercise-figure";
import { SetForm } from "@/components/body/set-form";
import { SetRows, fromRows, toRows } from "@/components/body/set-rows";
import { weightNote } from "@/modules/fitness/workout";
import { celebrateRecord } from "@/components/body/record-moment";
import { addSets } from "@/app/(app)/body/strength-actions";
import { logWorkout } from "@/app/(app)/fitness/actions";
import { MUSCLES, MUSCLE_LABEL, type Muscle } from "@/modules/body/muscles";
import {
  EQUIPMENT_LABEL, EXERCISE_BY_ID, FAMILY_BY_ID, LIBRARY, SETTING_LABEL, alternativesFor, findExercise, searchLibrary, variationsOf,
  type Equipment, type Exercise, type Setting,
} from "@/modules/fitness/library";
import { useSafeActionState } from "@/lib/use-safe";

export type Recency = Record<Muscle, { daysAgo: number | null; week: number; status: "recovering" | "ready" | "due" | "never" }>;
export type History = Record<string, { when: string; last: string; best: string | null; date: string; sets: { weight: number | null; reps: number }[] }>;

const SETTINGS: Setting[] = ["gym", "home", "calisthenics", "yoga", "cardio"];
const EQUIPMENT: Equipment[] = ["barbell", "dumbbell", "kettlebell", "machine", "cable", "smith", "ez_bar", "trap_bar", "band", "bodyweight", "bar", "bench", "mat", "cardio", "ball", "rope", "belt", "suspension"];
const STATUS_TONE: Record<Recency[Muscle]["status"], string> = { recovering: "bg-lilac text-lilac-ink", ready: "bg-accent-soft text-fg", due: "bg-yellow text-yellow-ink", never: "bg-surface-2 text-fg-muted" };
const PAGE = 48;

export type ExerciseContext = { recent: string[]; recency: Recency; history: History };

/** "Log new sets": the exercise library in a sheet. */
export function ExercisePicker({ ownerId, today, recent, recency, history, label }: { ownerId: string; today: string; label: string } & ExerciseContext) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <AddButton label={label} onClick={() => { setKey((k) => k + 1); setOpen(true); }} />
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Log an exercise")}>
        <ExerciseBrowser key={key} ownerId={ownerId} today={today} recent={recent} recency={recency} history={history} />
      </Sheet>
    </>
  );
}

/**
 * The exercise library: browse (search, where, muscle, equipment), by muscle (last trained, sets this week,
 * recovering / ready / due), and one exercise with its variations and logging. In the Strength sheet and in Log.
 */
export function ExerciseBrowser({ ownerId, today, recent, recency, history }: { ownerId: string; today: string } & ExerciseContext) {
  const t = useT();
  const [view, setView] = useState<"browse" | "muscles" | "custom" | string>("browse");
  const [q, setQ] = useState("");
  const [setting, setSetting] = useState<Setting | null>(null);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [showKit, setShowKit] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const results = useMemo(() => searchLibrary(q, { setting, muscle, equipment }), [q, setting, muscle, equipment]);
  const recentMoves = useMemo(() => recent.map((n) => findExercise(n)).filter((e): e is Exercise => Boolean(e)).filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i).slice(0, 6), [recent]);
  const filtered = Boolean(q || setting || muscle || equipment.length);
  const detail = EXERCISE_BY_ID.get(view);
  const ago = (d: number | null) => (d === null ? t("not yet") : d === 0 ? t("today") : d === 1 ? t("yesterday") : t("{n} days ago", { n: d }));
  const statusLabel = (s: Recency[Muscle]["status"]) => ({ recovering: t("Recovering"), ready: t("Ready"), due: t("Due"), never: t("Not yet") })[s];
  const hist = (e: Exercise) => history[e.id] ?? history[e.name.toLowerCase()];
  const reset = () => { setView("browse"); };

  const card = (e: Exercise) => {
    const h = hist(e);
    const ways = variationsOf(e).length;
    return (
      <button key={e.id} type="button" onClick={() => setView(e.id)} className="pressable flex flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[0_0_0_1px_var(--border)] hover:shadow-[0_0_0_1.5px_var(--accent)]">
        <span className="grid h-20 place-items-center bg-white/70 px-1"><ExerciseFigure id={e.id} pose={e.pose} label={e.name} className="h-[76px] w-full" /></span>
        <span className="block px-2.5 pb-2.5 pt-2">
          <span className="block text-[14px] font-semibold leading-tight">{e.name}</span>
          <span className="mt-0.5 block text-[12px] text-fg-muted">{t(MUSCLE_LABEL[e.muscle])} · {t(EQUIPMENT_LABEL[e.equipment])}{ways > 1 ? ` · ${t("{n} ways", { n: ways })}` : ""}</span>
          {h ? <span className="mt-0.5 block text-[12px] font-medium text-accent">{t("Last: {when}", { when: h.when })}</span> : null}
        </span>
      </button>
    );
  };

  return (
    <>
        {detail ? (
          <ExerciseDetail key={detail.id} e={detail} ownerId={ownerId} today={today} history={hist(detail)} recency={recency} onBack={reset} onPick={(id) => setView(id)} />
        ) : view === "custom" ? (
          <div className="space-y-3">
            <button type="button" onClick={reset} className="flex items-center gap-1 text-[13px] text-fg-muted hover:text-fg"><ChevronLeft className="size-4" aria-hidden />{t("Back to the list")}</button>
            <SetForm ownerId={ownerId} today={today} recent={recent} />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="flex h-11 items-center gap-2 rounded-2xl bg-surface-2 px-3.5">
              <Search className="size-4 text-fg-muted" aria-hidden />
              <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); setView("browse"); }} placeholder={t("Search {n} exercises", { n: LIBRARY.length })} aria-label={t("Search exercises")} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
            </label>
            <div role="tablist" aria-label={t("How to find it")} className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1 text-[13px] font-medium">
              {([["browse", t("Browse")], ["muscles", t("By muscle")]] as const).map(([v, l]) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cx("rounded-xl py-2", view === v ? "bg-surface text-fg shadow-sm" : "text-fg-muted")}>{l}</button>
              ))}
            </div>

            {view === "muscles" ? (
              <ul className="space-y-1.5">
                {[...MUSCLES].sort((a, b) => ({ due: 0, never: 1, ready: 2, recovering: 3 }[recency[a].status] - { due: 0, never: 1, ready: 2, recovering: 3 }[recency[b].status])).map((m) => {
                  const r = recency[m];
                  return (
                    <li key={m}>
                      <button type="button" onClick={() => { setMuscle(m); setView("browse"); setLimit(PAGE); }} className="pressable flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-2.5 text-left shadow-[0_0_0_1px_var(--border)]">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold">{t(MUSCLE_LABEL[m])}</span>
                          <span className="mt-1 flex items-center gap-2 text-[12px] text-fg-muted">
                            <span className="block h-1.5 w-20 overflow-hidden rounded-full bg-surface-2" aria-hidden><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (r.week / 10) * 100)}%` }} /></span>
                            {t("{n} sets this week", { n: r.week })} · {(r.daysAgo === null ? t("not trained yet") : t("trained {when}", { when: ago(r.daysAgo) }))}
                          </span>
                        </span>
                        <span className={cx("rounded-full px-2.5 py-1 text-[12px] font-semibold", STATUS_TONE[r.status])}>{statusLabel(r.status)}</span>
                      </button>
                    </li>
                  );
                })}
                <li className="px-1 pt-1 text-[12px] text-fg-muted">{t("About 10 hard sets a week keeps a muscle growing. Recovering: worked hard in the last two days. Due: a week or more since.")}</li>
              </ul>
            ) : (
              <>
                <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="radiogroup" aria-label={t("Where")}>
                  {[null, ...SETTINGS].map((s) => (
                    <button key={s ?? "all"} type="button" role="radio" aria-checked={setting === s} onClick={() => { setSetting(s); setLimit(PAGE); }} className={cx("h-9 shrink-0 rounded-full px-3.5 text-[13px]", setting === s ? "bg-fg font-semibold text-bg" : "bg-surface-2 font-medium")}>
                      {s ? t(SETTING_LABEL[s]) : t("All")}
                    </button>
                  ))}
                </div>
                <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]" role="radiogroup" aria-label={t("Muscle")}>
                  {[null, ...MUSCLES].map((m) => (
                    <button key={m ?? "all"} type="button" role="radio" aria-checked={muscle === m} onClick={() => { setMuscle(m); setLimit(PAGE); }} className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-xl border-[1.5px] px-3 text-[13px] font-medium", muscle === m ? "border-accent bg-accent-soft" : "border-border bg-surface")}>
                      {m ? <><span className={cx("size-2 rounded-full", recency[m].status === "recovering" ? "bg-lilac" : recency[m].status === "due" ? "bg-yellow" : recency[m].status === "ready" ? "bg-accent" : "bg-border")} aria-hidden />{t(MUSCLE_LABEL[m])}</> : t("All muscles")}
                    </button>
                  ))}
                </div>
                {muscle ? (
                  <p className="rounded-2xl bg-surface-2 px-3 py-2 text-[13px]">
                    <b className="font-semibold">{t(MUSCLE_LABEL[muscle])}</b>: {statusLabel(recency[muscle].status).toLowerCase()} · {(recency[muscle].daysAgo === null ? t("not trained yet") : t("trained {when}", { when: ago(recency[muscle].daysAgo) }))} · {t("{n} sets this week", { n: recency[muscle].week })}
                  </p>
                ) : null}
                <div>
                  <button type="button" onClick={() => setShowKit((s) => !s)} aria-expanded={showKit} className="flex items-center gap-1 text-[13px] font-medium text-accent">
                    {equipment.length ? t("Equipment: {list}", { list: equipment.map((x) => t(EQUIPMENT_LABEL[x])).join(", ") }) : t("Any equipment")}
                    <ChevronDown className={cx("size-4 transition-transform", showKit && "rotate-180")} aria-hidden />
                  </button>
                  {showKit ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {EQUIPMENT.map((x) => {
                        const on = equipment.includes(x);
                        return <button key={x} type="button" aria-pressed={on} onClick={() => { setEquipment(on ? equipment.filter((y) => y !== x) : [...equipment, x]); setLimit(PAGE); }} className={cx("h-8 rounded-lg border-[1.5px] px-2.5 text-[12.5px]", on ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface")}>{t(EQUIPMENT_LABEL[x])}</button>;
                      })}
                    </div>
                  ) : null}
                </div>

                {!filtered && recentMoves.length ? (
                  <section className="space-y-2">
                    <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Recent")}</h3>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{recentMoves.map(card)}</div>
                  </section>
                ) : null}
                <section className="space-y-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{filtered ? t("{n} exercises", { n: results.length }) : t("All exercises")}</h3>
                  {results.length ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">{results.slice(0, limit).map(card)}</div>
                  ) : (
                    <p className="rounded-2xl bg-surface-2 px-3 py-3 text-[14px] text-fg-muted">{t("Nothing matches. Clear a filter, or add your own below.")}</p>
                  )}
                  {results.length > limit ? <Button variant="secondary" className="w-full" onClick={() => setLimit((l) => l + PAGE)}>{t("Show more ({n} left)", { n: results.length - limit })}</Button> : null}
                </section>
              </>
            )}
            <button type="button" onClick={() => setView("custom")} className="w-full rounded-2xl border border-dashed border-border px-4 py-3 text-left text-[14px] text-fg-muted hover:bg-surface">{t("Not in the list? Add your own exercise")}</button>
          </div>
        )}
    </>
  );
}

/** One exercise: start → finish, its variations, form tips, the muscles it works, your last time, and logging. */
function ExerciseDetail({ e, ownerId, today, history, recency, onBack, onPick }: { e: Exercise; ownerId: string; today: string; history: History[string] | undefined; recency: Recency; onBack: () => void; onPick: (id: string) => void }) {
  const t = useT();
  const family = FAMILY_BY_ID.get(e.family);
  const ways = variationsOf(e);
  const total = 1 + e.helpers.length * 0.5;
  const works = [[e.muscle, 1] as const, ...e.helpers.map((h) => [h, 0.5] as const)].map(([m, w]) => ({ m, pct: Math.round((w / total) * 100) }));
  const others = alternativesFor(e, (Object.keys(EQUIPMENT_LABEL) as Equipment[]).filter((x) => x !== e.equipment)).slice(0, 4);
  const r = recency[e.muscle];
  return (
    <div className="space-y-3.5">
      <button type="button" onClick={onBack} className="flex items-center gap-1 text-[13px] text-fg-muted hover:text-fg"><ChevronLeft className="size-4" aria-hidden />{t("All exercises")}</button>
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{[e.muscle, ...e.helpers].map((m) => t(MUSCLE_LABEL[m])).join(" · ")}</p>
        <h3 className="font-display text-[28px] leading-tight tracking-[-0.02em]">{e.name}</h3>
        <p className="mt-0.5 text-[13px] text-fg-muted">{t(EQUIPMENT_LABEL[e.equipment])} · {t(MUSCLE_LABEL[e.muscle])} {t("last trained {when}", { when: r.daysAgo === null ? t("not yet") : r.daysAgo === 0 ? t("today") : r.daysAgo === 1 ? t("yesterday") : t("{n} days ago", { n: r.daysAgo }) })}</p>
      </div>
      <div className="rounded-[22px] bg-white/70 p-3 shadow-[0_0_0_1px_var(--border)]"><ExerciseMotion id={e.id} pose={e.pose} label={e.name} startLabel={t("Start")} endLabel={t("Finish")} /></div>
      <Show3D key={e.id} id={e.id} name={e.name} wide />
      {ways.length > 1 ? (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="radiogroup" aria-label={t("Variations")}>
          {ways.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={v.id === e.id} onClick={() => onPick(v.id)} className={cx("shrink-0 rounded-2xl px-3 py-2 text-left", v.id === e.id ? "bg-fg text-bg" : "bg-surface-2")}>
              <span className="block text-[13px] font-semibold">{v.name.replace(new RegExp(`\\s*${family?.name ?? "$^"}\\s*`, "i"), "") || v.name}</span>
              <span className="block text-[11.5px] opacity-80">{t(EQUIPMENT_LABEL[v.equipment])}</span>
            </button>
          ))}
        </div>
      ) : null}
      <LogIt e={e} ownerId={ownerId} today={today} history={history} />
      {family ? (
        <ol className="space-y-1.5 text-[14px] leading-snug">
          {family.cues.map((c, i) => <li key={i} className="flex gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">{i + 1}</span>{c}</li>)}
        </ol>
      ) : null}
      <div className="space-y-1.5 rounded-2xl bg-surface p-3 shadow-[0_0_0_1px_var(--border)]">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Works")}</p>
        {works.map((w, i) => (
          <div key={w.m} className="flex items-center gap-2.5 text-[13px]">
            <span className="w-24 shrink-0">{t(MUSCLE_LABEL[w.m])}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden><span className="block h-full rounded-full" style={{ width: `${w.pct}%`, background: i === 0 ? "var(--blue)" : "var(--lilac)" }} /></span>
            <span className="w-9 text-right text-[12px] text-fg-muted">{w.pct}%</span>
          </div>
        ))}
      </div>
      {others.length ? (
        <section className="space-y-2">
          <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{t("Kit taken? Same muscle with something else")}</h4>
          <div className="grid grid-cols-2 gap-2">
            {others.map((o) => (
              <button key={o.id} type="button" onClick={() => onPick(o.id)} className="pressable flex items-center gap-2 rounded-2xl bg-surface p-2 text-left shadow-[0_0_0_1px_var(--border)]">
                <ExerciseFigure id={o.id} pose={o.pose} label={o.name} className="h-11 w-14 shrink-0" />
                <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{o.name}</span><span className="block text-[11.5px] text-fg-muted">{t(EQUIPMENT_LABEL[o.equipment])}</span></span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** Log it: sets of reps (weight from last time), or minutes for cardio, yoga and stretching. */
function LogIt({ e, ownerId, today, history }: { e: Exercise; ownerId: string; today: string; history: History[string] | undefined }) {
  const t = useT();
  const [state, action] = useSafeActionState(addSets, null);
  const [wState, wAction] = useSafeActionState(logWorkout, null);
  useEffect(() => celebrateRecord(state?.record), [state]);
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState(() => (history?.sets.length ? toRows(history.sets.slice(0, 10)) : toRows(Array.from({ length: 3 }, () => ({ weight: null, reps: 8 })))));
  // What this sheet has saved since it opened: its history doesn't reload.
  const [sent, setSent] = useState<{ date: string; sets: { weight: number | null; reps: number }[] } | null>(null);
  const [just, setJust] = useState<typeof sent>(null);
  const [answered, setAnswered] = useState(state);
  if (answered !== state) {
    setAnswered(state);
    if (state?.ok) setSent(just);
  }
  // Already logged that day: the rows are those sets, and saving changes them.
  const saved = sent?.date === date ? sent.sets : history?.date === date ? history.sets : null;
  const head = (
    <div className="flex justify-between gap-2 text-[13px] text-fg-muted">
      <span>{history ? <>{t("Last time")} ({history.when}): <b className="font-semibold text-fg">{history.last}</b></> : t("First time: start light")}</span>
      {history?.best ? <span className="font-semibold text-accent">{t("Best {x}", { x: history.best })}</span> : null}
    </div>
  );
  if (e.unit === "time") {
    return (
      <form action={wAction} className="space-y-2.5 rounded-[20px] bg-surface p-3.5 shadow-[0_0_0_1px_var(--border)]">
        <input type="hidden" name="ownerId" value={ownerId} />
        <input type="hidden" name="kind" value={e.kind} />
        <input type="hidden" name="title" value={e.name} />
        <div className="grid grid-cols-2 gap-2.5">
          <Field label={t("Minutes")}><Input name="duration_minutes" type="number" min={1} max={600} defaultValue={e.kind === "yoga" || e.kind === "other" ? 15 : 30} required /></Field>
          <Field label={t("Date")}><Input name="performed_on" type="date" max={today} defaultValue={today} /></Field>
        </div>
        <SubmitButton className="w-full">{t("Log workout")}</SubmitButton>
        <ActionMessage state={wState} />
      </form>
    );
  }
  return (
    <form action={action} onSubmit={() => setJust({ date, sets: fromRows(rows) })} className="space-y-2.5 rounded-[20px] bg-surface p-3.5 shadow-[0_0_0_1px_var(--border)]">
      {head}
      <input type="hidden" name="ownerId" value={ownerId} />
      <input type="hidden" name="exercise" value={e.name} />
      <input type="hidden" name="muscle" value={e.muscle} />
      {saved && saved.length <= 10 ? <input type="hidden" name="replace" value={JSON.stringify(saved)} /> : null}
      <SetRows rows={rows} onChange={setRows} weightLabel={e.equipment === "bodyweight" || e.equipment === "bar" ? t("Extra kg") : weightNote(e.equipment) ? t("Kg each") : t("Weight (kg)")} note={weightNote(e.equipment) ? t(weightNote(e.equipment)!) : null} />
      <Field label={t("Date")}><Input name="performed_on" type="date" max={today} value={date} onChange={(x) => setDate(x.target.value)} /></Field>
      <SubmitButton className="w-full">{saved && saved.length <= 10 ? t("Save {n} sets", { n: rows.length }) : t("Log {n} sets", { n: rows.length })}</SubmitButton>
      <ActionMessage state={state} toast={!state?.record} />
    </form>
  );
}
