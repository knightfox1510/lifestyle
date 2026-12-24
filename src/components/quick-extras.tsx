"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Check, Repeat } from "lucide-react";
import { Button, Input, Skeleton, Textarea, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { getExerciseContext, getQuickExtras } from "@/lib/quick-actions";
import { ExerciseBrowser } from "@/components/fitness/exercise-picker";
import { DrinkPicker } from "@/app/(app)/private/drink-picker";
import { getDrinkPickerData } from "@/app/(app)/private/actions";
import { repeatSession } from "@/app/(app)/body/strength-actions";
import { logGoalSession } from "@/app/(app)/fitness/actions";
import { addTask } from "@/app/(app)/plan/tasks-actions";
import { quickAddGrocery } from "@/app/(app)/groceries/actions";
import { toggleHabit } from "@/app/(app)/habits/actions";
import { completeChore } from "@/app/(app)/chores/actions";
import { addEntry } from "@/app/(app)/jars/actions";
import { setDayNote } from "@/app/(app)/close/actions";
import { KIND_META } from "@/modules/fitness/meta";
import { addDays } from "@/lib/dates";

export type ExtraStep = "lift" | "workout" | "drinks" | "task" | "grocery" | "habit" | "chore" | "jar" | "note";
type Extras = Awaited<ReturnType<typeof getQuickExtras>>;
type Done = (message: string) => void;

const chip = (on: boolean) => cx("pressable rounded-full px-3.5 py-2 text-[14px] font-medium", on ? "bg-ink text-cream" : "bg-surface shadow-[0_0_0_1px_var(--border)]");
const row = "flex items-center gap-3 rounded-[18px] bg-surface p-3 shadow-[0_0_0_1px_var(--border)]";

/** The extra ＋ tiles: each a two-tap screen. Data loads when one opens. */
export function ExtraStepView({ step, ownerId, done }: { step: ExtraStep; ownerId: string; done: Done }) {
  const [x, setX] = useState<Extras | null>(null);
  useEffect(() => {
    let alive = true;
    if (step !== "grocery" && step !== "task" && step !== "note" && step !== "drinks") getQuickExtras().then((d) => alive && setX(d));
    return () => { alive = false; };
  }, [step]);
  const needsData = step !== "grocery" && step !== "task" && step !== "note" && step !== "workout" && step !== "drinks";
  if (needsData && !x) return <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>;
  switch (step) {
    case "lift": return <Lift x={x!} ownerId={ownerId} done={done} />;
    case "workout": return <Workout ownerId={ownerId} done={done} />;
    case "drinks": return <Drinks done={done} />;
    case "task": return <TaskStep done={done} />;
    case "grocery": return <Grocery done={done} />;
    case "habit": return <Habits x={x!} ownerId={ownerId} done={done} />;
    case "chore": return <Chores x={x!} done={done} />;
    case "jar": return <Jars x={x!} done={done} />;
    case "note": return <Note done={done} />;
  }
}

function useRun() {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ error?: string; message?: string }>, ok: (r: { message?: string }) => void) =>
    start(async () => {
      const r: { error?: string; message?: string } = await f().catch(() => ({ error: "That didn't work. Check your connection and try again." }));
      if (r.error) toast(r.error, { tone: "error" });
      else ok(r);
    });
  return { pending, run };
}

/** Lift: do the last session again in one tap, or pick from the exercise library (the same one as Workouts → Strength). */
function Lift({ x, ownerId, done }: { x: Extras; ownerId: string; done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [ctx, setCtx] = useState<Awaited<ReturnType<typeof getExerciseContext>> | undefined>(undefined);
  useEffect(() => { let alive = true; getExerciseContext().then((c) => alive && setCtx(c)); return () => { alive = false; }; }, []);
  return (
    <div className="space-y-3">
      {x.lastLift ? (
        <button type="button" disabled={pending} onClick={() => run(() => repeatSession(ownerId, x.lastLift!.date, x.today), (r) => done(r.message ?? t("Logged")))} className={cx(row, "w-full text-left")}>
          <Repeat className="size-5 shrink-0 text-blue" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold">{t("Do your last session again")}</span>
            <span className="block truncate text-[12px] text-fg-muted">{x.lastLift.names.join(", ")} · {t("{n} sets", { n: x.lastLift.sets })}</span>
          </span>
        </button>
      ) : null}
      {ctx === undefined ? <Skeleton className="h-64" /> : ctx ? <ExerciseBrowser ownerId={ctx.ownerId} today={ctx.today} recent={ctx.recent} recency={ctx.recency} history={ctx.history} /> : null}
    </div>
  );
}

/** Drinks: the private log's drink picker (brands, measures, mixers). Saved to the private log; calories show in Food. */
function Drinks({ done }: { done: Done }) {
  const [d, setD] = useState<Awaited<ReturnType<typeof getDrinkPickerData>> | undefined>(undefined);
  useEffect(() => { let alive = true; getDrinkPickerData().then((x) => alive && setD(x)); return () => { alive = false; }; }, []);
  if (d === undefined) return <Skeleton className="h-64" />;
  if (!d) return null;
  return <DrinkPicker date={d.today} today={d.today} recent={d.recent} onDone={done} quiet />;
}

const WORKOUT_KINDS = ["walk", "run", "yoga", "cycle", "gym", "swim", "dance", "sport"] as const;
function Workout({ ownerId, done }: { ownerId: string; done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [kind, setKind] = useState<(typeof WORKOUT_KINDS)[number]>("walk");
  const [min, setMin] = useState(30);
  const today = new Date().toLocaleDateString("en-CA");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("What did you do?")}>
        {WORKOUT_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{KIND_META[k].icon} {t(KIND_META[k].label)}</button>)}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Minutes")}>
        {[15, 20, 30, 45, 60, 90].map((m) => <button key={m} type="button" aria-pressed={min === m} onClick={() => setMin(m)} className={chip(min === m)}>{m} {t("min")}</button>)}
      </div>
      <Button className="w-full" disabled={pending} onClick={() => run(() => logGoalSession(ownerId, kind, today, min), () => done(t("{what}, {n} min logged", { what: t(KIND_META[kind].label), n: min })))}>{t("Log workout")}</Button>
    </div>
  );
}

function TaskStep({ done }: { done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<"today" | "tomorrow" | "later">("today");
  const today = new Date().toLocaleDateString("en-CA");
  const save = () => {
    const f = new FormData();
    f.set("title", title);
    if (when !== "later") f.set("planned_date", when === "today" ? today : addDays(today, 1));
    run(() => addTask(null, f), () => { done(t("Task added: {title}", { title })); setTitle(""); });
  };
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (title.trim()) save(); }}>
      <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("What needs doing?")} aria-label={t("What needs doing?")} maxLength={160} />
      <div className="flex gap-1.5">
        {(["today", "tomorrow", "later"] as const).map((w) => <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(w)} className={chip(when === w)}>{w === "today" ? t("Today") : w === "tomorrow" ? t("Tomorrow") : t("Someday")}</button>)}
      </div>
      <Button type="submit" className="w-full" disabled={pending || !title.trim()}>{t("Add task")}</Button>
    </form>
  );
}

function Grocery({ done }: { done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [name, setName] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; const f = new FormData(); f.set("name", name); run(() => quickAddGrocery(null, f), (r) => { done(r.message ?? t("Added to the list")); setName(""); }); }}>
      <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Milk, 2 dozen eggs, atta…")} aria-label={t("Grocery item")} maxLength={120} />
      <Button type="submit" className="w-full" disabled={pending || !name.trim()}>{t("Add to the list")}</Button>
    </form>
  );
}

function Habits({ x, ownerId, done }: { x: Extras; ownerId: string; done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [ticked, setTicked] = useState<string[]>([]);
  if (!x.habits.length) return <Empty href="/habits" text={t("No habits yet.")} link={t("Add one")} />;
  return (
    <ul className="space-y-2">
      {x.habits.map((h) => {
        const on = h.done || ticked.includes(h.id);
        return (
          <li key={h.id} className={row}>
            <span className="text-[20px]" aria-hidden>{h.icon ?? "✨"}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{h.name}</span>
            <Button size="sm" variant={on ? "secondary" : "primary"} disabled={pending || on} onClick={() => run(() => toggleHabit(h.id, ownerId, x.today, true), () => { setTicked((a) => [...a, h.id]); done(t("{name} done", { name: h.name })); })}>
              <Check className="size-4" aria-hidden /> {on ? t("Done") : t("Tick")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function Chores({ x, done }: { x: Extras; done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [gone, setGone] = useState<string[]>([]);
  const list = x.chores.filter((c) => !gone.includes(c.id));
  if (!list.length) return <Empty href="/chores" text={t("Nothing due. Nice.")} link={t("All chores")} />;
  return (
    <ul className="space-y-2">
      {list.map((c) => (
        <li key={c.id} className={row}>
          <span className="text-[20px]" aria-hidden>{c.emoji ?? "🧹"}</span>
          <span className="min-w-0 flex-1 truncate font-medium">{c.name}{c.next_due_on < x.today ? <span className="ml-1.5 text-[12px] font-normal text-danger">{t("overdue")}</span> : null}</span>
          <Button size="sm" disabled={pending} onClick={() => run(() => completeChore(c.id), () => { setGone((g) => [...g, c.id]); done(t("{name} done", { name: c.name })); })}><Check className="size-4" aria-hidden /> {t("Done")}</Button>
        </li>
      ))}
    </ul>
  );
}

function Jars({ x, done }: { x: Extras; done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [jar, setJar] = useState(x.jars[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  if (!x.jars.length) return <Empty href="/jars" text={t("No jars yet.")} link={t("Start one")} />;
  const cur = x.jars.find((j) => j.id === jar);
  const sym = cur?.currency === "INR" ? "₹" : `${cur?.currency ?? ""} `;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">{x.jars.map((j) => <button key={j.id} type="button" aria-pressed={jar === j.id} onClick={() => setJar(j.id)} className={chip(jar === j.id)}>{j.emoji ?? "🫙"} {j.name}</button>)}</div>
      <div className="flex flex-wrap gap-1.5">{[100, 500, 1000, 2000].map((a) => <button key={a} type="button" aria-pressed={amount === String(a)} onClick={() => setAmount(String(a))} className={chip(amount === String(a))}>{sym}{a.toLocaleString("en-IN")}</button>)}</div>
      <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t("Or type an amount")} aria-label={t("Amount")} />
      <Button className="w-full" disabled={pending || !(Number(amount) > 0)} onClick={() => run(() => addEntry(jar, { amount, direction: "in" }), () => done(t("{amount} into {jar}", { amount: `${sym}${Number(amount).toLocaleString("en-IN")}`, jar: cur?.name ?? "" })))}>{t("Put it in")}</Button>
    </div>
  );
}

function Note({ done }: { done: Done }) {
  const t = useT();
  const { pending, run } = useRun();
  const [text, setText] = useState("");
  const today = new Date().toLocaleDateString("en-CA");
  return (
    <div className="space-y-3">
      <Textarea autoFocus rows={2} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Travelled, slept badly, great day…")} aria-label={t("Today's note")} />
      <p className="text-[12px] text-fg-muted">{t("One line for today. It shows on your day and in your weekly review; it replaces today's earlier note.")}</p>
      <Button className="w-full" disabled={pending || !text.trim()} onClick={() => run(() => setDayNote(today, text.trim()), () => done(t("Note saved")))}>{t("Save note")}</Button>
    </div>
  );
}

function Empty({ href, text, link }: { href: string; text: string; link: string }) {
  return <p className="rounded-2xl bg-surface-2 p-4 text-sm">{text} <Link href={href} className="text-accent underline">{link}</Link></p>;
}
