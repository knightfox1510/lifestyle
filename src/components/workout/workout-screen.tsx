"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { Button, Input, cx } from "@/components/ui";
import { Exercise3DPlayer } from "@/components/fitness/exercise-3d";
import { THREE_D } from "@/modules/fitness/three-d";
import { EXERCISE_BY_ID, EQUIPMENT_LABEL, FAMILY_BY_ID, LIBRARY, alternativesFor, type Equipment, type Exercise } from "@/modules/fitness/library";
import { MUSCLE_LABEL, weeklyBand, type Muscle } from "@/modules/body/muscles";
import { dequeue, enqueue, isHold, lighter, platesPerSide, stalled, stepFor, suggest, usesPlates, usesWeight, warmups, type LiftSet, type Suggestion, type Waiting, type QuickKind } from "@/modules/fitness/workout";
import { todayIn } from "@/lib/dates";
import { finishWorkout, markHurts, quickDone, saveExercise, saveWorkoutPrefs } from "@/app/(app)/body/workout/actions";
import type { Spec, WorkoutData } from "@/lib/workout";

const QUEUE = "hearth:lift-queue";
const LOWER: Muscle[] = ["quads", "hamstrings", "glutes", "calves"];

const read = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; }
};
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full or private mode */ } };

/** Keep the screen on while the workout is open, where the phone allows it. */
function useAwake() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const get = async () => {
      try { if (document.visibilityState === "visible") lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch { lock = null; }
    };
    void get();
    document.addEventListener("visibilitychange", get);
    return () => { document.removeEventListener("visibilitychange", get); void lock?.release().catch(() => {}); };
  }, []);
}

/** When the first exercise of this workout was marked, kept on the phone (for the minutes at the end). */
const startedAt = (key: string) => read<{ started?: number }>(key, {}).started ?? null;
const startClock = (key: string) => { if (!startedAt(key)) write(key, { ...read<object>(key, {}), started: Date.now() }); };
const minutesSince = (from: number | null) => (from ? Math.round((Date.now() - from) / 60_000) : 0);

/** What the server has, with anything still waiting on this phone laid over it. */
function withWaiting(saved: Record<string, LiftSet[]>, ownerId: string, date: string) {
  const out = { ...saved };
  for (const q of read<Waiting[]>(QUEUE, [])) {
    const name = EXERCISE_BY_ID.get(q.exerciseId)?.name;
    if (!name || q.ownerId !== ownerId || q.date !== date) continue;
    if (q.sets.length) out[name] = q.sets; else delete out[name];
  }
  return out;
}

type Item = { key: string; spec: Spec; e: Exercise | null; tip: Suggestion; start: LiftSet[] };

export function WorkoutScreen({ data }: { data: WorkoutData }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, run] = useTransition();
  useAwake();
  const { date, today, ownerId, me, day, gym } = data;
  const stateKey = `hearth:workout:${ownerId}:${date}`;
  const [short, setShort] = useState(false);
  const [light, setLight] = useState(false);
  const [away, setAway] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [show3d, setShow3d] = useState(true);
  const [edit, setEdit] = useState<{ key: string; set: number } | null>(null);
  const [values, setValues] = useState<Record<string, LiftSet[]>>({});
  const [done, setDone] = useState<Record<string, LiftSet[]>>(data.done);
  // Fresh numbers from the server (a save, or a change made elsewhere) replace what's on screen.
  const [shown, setShown] = useState(data.done);
  if (shown !== data.done) {
    setShown(data.done);
    setDone(withWaiting(data.done, data.ownerId, data.date));
  }
  const [swaps, setSwaps] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [swapping, setSwapping] = useState<string | null>(null);
  const [adding, setAdding] = useState("");
  const [cardio, setCardio] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [feel, setFeel] = useState<"easy" | "right" | "hard" | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [gymEdit, setGymEdit] = useState(false);
  const [gymForm, setGymForm] = useState(gym);

  // What was swapped, skipped or added today is kept on this phone, so leaving half-way loses nothing.
  useEffect(() => {
    const s = read<{ swaps?: Record<string, string>; skipped?: string[]; extra?: string[]; values?: Record<string, LiftSet[]>; short?: boolean; light?: boolean; away?: boolean }>(stateKey, {});
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restored once from the phone
    setSwaps(s.swaps ?? {}); setSkipped(s.skipped ?? []); setExtra(s.extra ?? []); setValues(s.values ?? {});
    setShort(Boolean(s.short)); setLight(Boolean(s.light)); setAway(Boolean(s.away));
  }, [stateKey]);
  const persist = (patch: object) => write(stateKey, { ...read<object>(stateKey, {}), swaps, skipped, extra, values, short, light, away, ...patch });
  // Left open overnight: move on to the new day rather than logging onto yesterday.
  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible" && date === today && navigator.onLine && todayIn(data.tz) !== today) router.refresh(); };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [date, today, data.tz, router]);

  const flush = useCallback(async () => {
    const queue = read<Waiting[]>(QUEUE, []);
    let sent = 0;
    for (const item of queue) {
      try {
        const r = await saveExercise({ ...item, seen: item.seen ?? [[]] });
        if (r.error) toast(t(r.error), { tone: "error" });
        write(QUEUE, dequeue(read<Waiting[]>(QUEUE, []), item));
        sent += 1;
      } catch { /* still no signal */ }
    }
    setWaiting(read<Waiting[]>(QUEUE, []).length);
    if (sent) router.refresh();
  }, [router, toast, t]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sends anything saved while offline
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [flush]);

  const build = useCallback((spec: Spec, key: string): Item => {
    const e = EXERCISE_BY_ID.get(spec.id) ?? null;
    const history = data.history[spec.name] ?? [];
    // Holds count seconds, so a rep range like 8–12 would be far too short.
    const reps = isHold(spec.name) && !/s/.test(spec.reps) && parseInt(spec.reps, 10) < 20 ? "30–45" : spec.reps;
    spec = { ...spec, reps };
    const tip = suggest({ history, reps, sets: spec.sets, equipment: e?.equipment ?? "bodyweight", gym, lower: e ? LOWER.includes(e.muscle) : false });
    const weight = light && e ? lighter(tip.weight, e.equipment, gym) : tip.weight;
    return { key, spec, e, tip, start: tip.reps.map((reps) => ({ weight, reps })) };
  }, [data.history, gym, light]);

  const items = useMemo(() => {
    const base = away && data.away.length ? data.away : data.plan;
    const named = (id: string): Spec => { const e = EXERCISE_BY_ID.get(id)!; return { id, name: e.name, sets: 3, reps: "8–12" }; };
    const list = (short ? base.slice(0, 3) : base).map((s) => (swaps[s.id] ? { ...named(swaps[s.id]), sets: s.sets, reps: s.reps } : s));
    // Anything already saved today that isn't in the list (a swap made elsewhere, an extra) still shows.
    const names = new Set(list.map((s) => s.name));
    const saved = Object.keys(data.done).filter((n) => !names.has(n)).map((n) => LIBRARY.find((e) => e.name === n)?.id).filter((x): x is string => Boolean(x));
    const added = [...new Set([...extra, ...saved])].filter((id) => EXERCISE_BY_ID.has(id) && !list.some((s) => s.id === id)).map(named);
    return [...list, ...added].filter((s) => !skipped.includes(s.id)).map((s) => build(s, s.id));
  }, [away, short, swaps, extra, skipped, data.plan, data.away, data.done, build]);

  // Edits made while going lighter are kept apart, so turning it off brings your own numbers back.
  const slot = (i: Item) => (light ? `light:${i.key}` : i.key);
  const lightened = (i: Item, sets?: LiftSet[]) => (light && sets && i.e ? sets.map((s) => ({ ...s, weight: lighter(s.weight, i.e!.equipment, gym) })) : undefined);
  const setsOf = (i: Item) => done[i.spec.name] ?? values[slot(i)] ?? lightened(i, values[i.key]) ?? i.start;
  const keep = (i: Item, sets: LiftSet[]) => setValues((v) => { const all = { ...v, [slot(i)]: sets }; persist({ values: all }); return all; });
  const left = items.filter((i) => !done[i.spec.name]);

  /** Kept on the phone and shown at once, before anything is sent: a slow or lost signal can't lose it. */
  const stage = (i: Item, sets: LiftSet[]) => {
    const before = done[i.spec.name];
    const input: Waiting = { ownerId, date, exerciseId: i.spec.id, sets, seen: [before ?? []] };
    const queue = enqueue(read<Waiting[]>(QUEUE, []), input);
    write(QUEUE, queue);
    setDone((d) => { const next = { ...d }; if (sets.length) next[i.spec.name] = sets; else delete next[i.spec.name]; return next; });
    return { name: i.spec.name, before, item: queue.at(-1)! };
  };
  const send = async ({ name, before, item }: ReturnType<typeof stage>) => {
    try {
      const r = await saveExercise(item);
      // Only drop it if nothing newer for this lift has been queued meanwhile.
      write(QUEUE, dequeue(read<Waiting[]>(QUEUE, []), item));
      // Only count down what was already showing as waiting; saves still on their way aren't "waiting".
      setWaiting((n) => (n ? read<Waiting[]>(QUEUE, []).length : 0));
      if (r.error) {
        toast(t(r.error), { tone: "error" });
        setDone((d) => { const next = { ...d }; if (before) next[name] = before; else delete next[name]; return next; });
        router.refresh();
      }
    } catch {
      // No signal: it stays on the phone and is sent when it's back.
      setWaiting(read<Waiting[]>(QUEUE, []).length);
    }
  };
  // Staged outside the transition, so the screen changes at once even while an earlier save is still on its way.
  const save = (i: Item, sets: LiftSet[]) => { const staged = stage(i, sets); run(() => send(staged)); };
  const markDone = (i: Item) => {
    startClock(stateKey);
    setEdit(null);
    save(i, setsOf(i));
  };
  const allDone = () => {
    startClock(stateKey);
    const staged = left.map((i) => stage(i, setsOf(i)));
    run(async () => { for (const s of staged) await send(s); });
  };
  const change = (i: Item, at: number, patch: Partial<LiftSet>) => {
    const next = setsOf(i).map((s, k) => (k === at || (patch.weight !== undefined && k > at) ? { ...s, ...patch } : s));
    keep(i, next);
    if (done[i.spec.name]) save(i, next);
  };

  const openFinish = () => {
    const spent = minutesSince(startedAt(stateKey));
    // Logged afterwards in a few taps: the planned length is nearer the truth than the time spent tapping.
    setMinutes(data.finished?.minutes ?? (date === today && spent >= 10 ? Math.min(spent, 240) : day.minutes || 45));
    setFinishing(true);
    window.scrollTo({ top: 0 });
  };
  const logged = items.filter((i) => done[i.spec.name]);
  const allSets = logged.flatMap((i) => done[i.spec.name]);
  const volume = allSets.reduce((a, s) => a + (s.weight ?? 0) * s.reps, 0);

  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx("rounded-full px-3 py-1.5 text-[13px]", on ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>{label}</button>
  );
  const step = (label: string, value: string, minus: () => void, plus: () => void) => (
    <div className="flex h-11 items-center justify-between rounded-2xl bg-surface-2 px-1.5">
      <button type="button" aria-label={t("Less {x}", { x: label })} onClick={minus} className="size-8 rounded-lg bg-surface text-lg">−</button>
      <b className="text-[16px] tabular-nums">{value}</b>
      <button type="button" aria-label={t("More {x}", { x: label })} onClick={plus} className="size-8 rounded-lg bg-surface text-lg">+</button>
    </div>
  );
  const card = "rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]";

  if (finishing) {
    const next = logged.map((i) => ({ i, tip: suggest({ history: [{ day: date, sets: done[i.spec.name] }, ...(data.history[i.spec.name] ?? [])], reps: i.spec.reps, sets: i.spec.sets, equipment: i.e?.equipment ?? "bodyweight", gym, lower: i.e ? LOWER.includes(i.e.muscle) : false }) }));
    const week = { ...data.weekSets } as Record<string, number>;
    for (const i of logged) if (i.e && !data.done[i.spec.name]) { const n = done[i.spec.name].length; week[i.e.muscle] = (week[i.e.muscle] ?? 0) + n; for (const h of i.e.helpers) week[h] = (week[h] ?? 0) + n / 2; }
    const worked = [...new Set(logged.flatMap((i) => (i.e ? [i.e.muscle] : [])))];
    return (
      <div className="space-y-3">
        <section className={cx(card, "space-y-3")}>
          <h2 className="font-display text-[24px] leading-tight">{t("Done. Nice work.")}</h2>
          <div className="grid grid-cols-3 gap-2">
            {[[String(minutes), t("minutes")], [String(allSets.length), t("sets")], [volume >= 1000 ? `${(volume / 1000).toFixed(1)}t` : `${Math.round(volume)} kg`, t("lifted")]].map(([v, l]) => <div key={l} className="rounded-2xl bg-surface-2 p-2.5"><b className="block text-[20px] tabular-nums">{v}</b><span className="text-[12px] text-fg-muted">{l}</span></div>)}
          </div>
          <label className="flex items-center gap-2 text-[13px]">{t("Minutes")}<Input type="number" inputMode="numeric" min={1} max={600} className="w-24" value={minutes ?? ""} onChange={(e) => setMinutes(Number(e.target.value) || null)} /></label>
          {data.finished?.band ? <p className="text-[12px] text-fg-muted">{t("Joined with your band's workout, counted once.")}</p> : null}
        </section>
        {next.length ? (
          <section className={cx(card, "space-y-1.5")}>
            <h3 className="text-[13px] font-semibold">{t("Next time")}</h3>
            {next.map(({ i, tip }) => <p key={i.key} className="flex justify-between gap-2 text-[13.5px]"><span>{i.spec.name}</span><span className="text-fg-muted">{tip.weight !== null ? `${tip.up ? "↑ " : ""}${tip.weight} kg` : `${tip.reps[0]} ${t("reps")}`}</span></p>)}
          </section>
        ) : null}
        {worked.length ? (
          <section className={cx(card, "space-y-1.5")}>
            <h3 className="text-[13px] font-semibold">{t("Muscles this week")}</h3>
            <p className="flex flex-wrap gap-1.5">{worked.map((m) => <span key={m} className={cx("rounded-full px-2.5 py-1 text-[12px]", weeklyBand(week[m] ?? 0) === "low" ? "bg-surface-2" : "bg-accent-soft")}>{t(MUSCLE_LABEL[m])} {Math.round(week[m] ?? 0)}</span>)}</p>
            <p className="text-[12px] text-fg-muted">{t("Hard sets this week; 10–20 grows muscle.")}</p>
          </section>
        ) : null}
        <section className={cx(card, "space-y-2")}>
          <p className="text-[13px] text-fg-muted">{t("How did it feel? (optional)")}</p>
          <div className="flex flex-wrap gap-2">{chip(feel === "easy", t("Easy"), () => setFeel("easy"))}{chip(feel === "right", t("Just right"), () => setFeel("right"))}{chip(feel === "hard", t("Hard"), () => setFeel("hard"))}</div>
          <Button className="w-full" disabled={pending || !minutes} onClick={() => run(async () => {
            try {
              const r = await finishWorkout({ ownerId, date, title: day.title, minutes: minutes!, feel });
              toast(t(r.error ?? r.message ?? "Workout saved."), r.error ? { tone: "error" } : undefined);
              if (!r.error) { try { localStorage.removeItem(stateKey); } catch { /* nothing to clear */ } router.push("/my-body"); router.refresh(); }
            } catch { toast(t("No signal. Your sets are kept; finish when you're back online."), { tone: "error" }); }
          })}>{t("Finish")}</Button>
          <Button variant="ghost" className="w-full" onClick={() => setFinishing(false)}>{t("Back to the exercises")}</Button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {data.partner ? (
        <div className="flex flex-wrap gap-2">
          <Link href={`/my-body/workout?date=${date}`} className={cx("rounded-full px-3 py-1.5 text-[13px]", ownerId === me ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>{t("You")} · {ownerId === me ? logged.length : data.partner.logged}</Link>
          <Link href={`/my-body/workout?date=${date}&who=${data.partner.id}`} className={cx("rounded-full px-3 py-1.5 text-[13px]", ownerId !== me ? "bg-fg font-semibold text-bg" : "bg-surface-2")}>{data.partner.name} · {ownerId !== me ? logged.length : data.partner.logged}</Link>
        </div>
      ) : null}
      {data.ready !== null ? <p className="px-1 text-[13px] text-fg-muted">{t("Readiness")} {data.ready}: {data.ready < 50 ? t("take it easier if it feels heavy.") : t("go as planned.")}</p> : null}
      <div className="flex flex-wrap gap-2">
        {data.plan.length > 3 ? chip(short, t("Short on time"), () => { setShort(!short); persist({ short: !short }); }) : null}
        {chip(light, t("Go lighter"), () => { setLight(!light); setEdit(null); persist({ light: !light }); })}
        {data.away.length ? chip(away, t("Hotel / home"), () => { setAway(!away); persist({ away: !away }); }) : null}
      </div>
      <div className="h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full bg-accent" style={{ width: `${items.length ? Math.round((logged.length / items.length) * 100) : 0}%` }} /></div>
      <p className="px-1 text-[12px] text-fg-muted">{t("{done} of {total} done", { done: logged.length, total: items.length })}{waiting ? ` · ${t("{n} waiting to send", { n: waiting })}` : ""}</p>

      {items.map((i, n) => {
        const sets = setsOf(i);
        const isDone = Boolean(done[i.spec.name]);
        const isOpen = open === i.key;
        const eq: Equipment = i.e?.equipment ?? "bodyweight";
        const history = data.history[i.spec.name] ?? [];
        const stuck = stalled(history, i.spec.reps);
        const best = Math.max(0, ...history.flatMap((h) => h.sets.map((s) => s.weight ?? 0)));
        const record = isDone && best > 0 && sets.some((s) => (s.weight ?? 0) > best);
        const top = sets[0]?.weight ?? null;
        const plates = platesPerSide(top, eq, gym);
        const warm = n === 0 || isOpen ? warmups(top, eq, gym) : [];
        const family = i.e ? FAMILY_BY_ID.get(i.e.family) : null;
        const others = i.e && swapping === i.key ? alternativesFor(i.e, Object.keys(EQUIPMENT_LABEL) as Equipment[]).filter((a) => !data.hurts.includes(a.id) && !items.some((x) => x.spec.id === a.id)).slice(0, 8) : [];
        const active = edit?.key === i.key ? sets[edit.set] : null;
        return (
          <section key={i.key} aria-label={i.spec.name} className={cx(card, isDone && "!bg-accent-soft/60")}>
            <button type="button" onClick={() => { setOpen(isOpen ? null : i.key); setSwapping(null); }} aria-expanded={isOpen} className="flex w-full items-center gap-3 text-left">
              <span aria-hidden className={cx("grid size-7 shrink-0 place-items-center rounded-full text-[12px]", isDone ? "bg-accent text-accent-fg" : "text-fg-muted ring-2 ring-inset ring-border")}>{isDone ? "✓" : n + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-semibold">{i.spec.name}</span>
                <span className="block text-[12px] text-fg-muted">{[i.e ? t(MUSCLE_LABEL[i.e.muscle]) : null, history[0] ? t("last {x}", { x: `${history[0].sets[0].weight !== null ? `${history[0].sets[0].weight} kg × ` : ""}${history[0].sets.map((s) => s.reps).join(", ")}` }) : t("new")].filter(Boolean).join(" · ")}</span>
              </span>
              {record ? <span className="rounded-full bg-yellow px-2.5 py-1 text-[11.5px] font-semibold text-yellow-ink">{t("Best yet")}</span> : null}
              <span aria-hidden className="text-fg-muted">{isOpen ? "▲" : "▼"}</span>
            </button>

            {isOpen ? (
              <div className="mt-3 space-y-2">
                {i.e && THREE_D[i.e.id] ? (show3d ? <Exercise3DPlayer key={i.e.id} id={i.e.id} name={i.spec.name} /> : null) : null}
                {i.e && THREE_D[i.e.id] ? <button type="button" onClick={() => setShow3d(!show3d)} className="text-[12px] text-fg-muted underline">{show3d ? t("Hide the 3D body") : t("Show in 3D")}</button> : null}
                <p className="rounded-xl bg-accent-soft/70 px-3 py-2 text-[12.5px]">💡 {light && i.tip.weight !== null ? t("Going lighter today: about 10% less than usual.") : t(i.tip.tip, i.tip.vars)}</p>
                {warm.length ? <p className="text-[12px] text-fg-muted">{t("Warm up (not counted)")}: {warm.map((w) => `${w.kg} × ${w.reps}`).join(" · ")}</p> : null}
                {plates ? <p className="text-[12px] text-fg-muted">{t("{kg} kg = {bar} kg bar + {plates} each side", { kg: top!, bar: gym.barKg, plates: plates.join(" + ") })}</p> : null}
                {family ? <p className="text-[12px] text-fg-muted">{family.cues.map((c) => t(c)).join(" · ")}</p> : null}
                {data.notes[i.spec.id] ? <p className="text-[12.5px]">📝 {data.notes[i.spec.id]}</p> : null}
              </div>
            ) : null}

            {stuck && !isDone ? (
              <div className="mt-2 rounded-xl bg-yellow/25 px-3 py-2 text-[12.5px]">
                <p><b>{t("Stalled at {kg} kg.", { kg: stuck.kg })}</b> {t("Try a lighter week at {kg} kg, or another version.", { kg: stuck.lighter })}</p>
                <div className="mt-1.5 flex gap-2">
                  {chip(false, t("Lighter week"), () => keep(i, sets.map((s) => ({ ...s, weight: stuck.lighter }))))}
                  {chip(false, t("Another version"), () => { setOpen(i.key); setSwapping(i.key); })}
                </div>
              </div>
            ) : null}

            <div className="mt-2.5 flex items-stretch gap-1.5">
              <div className="grid min-w-0 flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(sets.length, 4)}, minmax(0, 1fr))` }}>
                {sets.map((s, k) => (
                  <button key={k} type="button" onClick={() => setEdit(edit?.key === i.key && edit.set === k ? null : { key: i.key, set: k })} aria-label={t("Set {n} of {x}", { n: k + 1, x: i.spec.name })} className={cx("rounded-xl px-1 py-1.5 text-center", edit?.key === i.key && edit.set === k ? "bg-surface ring-2 ring-fg" : "bg-surface-2")}>
                    <span className="block text-[11px] text-fg-muted">{t("Set {n}", { n: k + 1 })}</span>
                    <b className="block truncate text-[14px] tabular-nums">{s.weight !== null && s.weight > 0 ? `${s.weight} × ` : ""}{s.reps}{isHold(i.spec.name) ? " s" : ""}</b>
                  </button>
                ))}
              </div>
              {isDone
                ? <button type="button" onClick={() => save(i, [])} className="w-16 shrink-0 rounded-xl bg-surface text-[12px] font-semibold text-fg-muted">{t("Undo")}</button>
                : <button type="button" onClick={() => markDone(i)} aria-label={t("Done: {x}", { x: i.spec.name })} className="w-16 shrink-0 rounded-xl bg-accent text-[13px] font-bold text-accent-fg">✓ {t("Done")}</button>}
            </div>

            {active && edit ? (
              <div className="mt-2 space-y-2 rounded-2xl bg-surface p-2.5 shadow-[0_0_0_1px_var(--border)]">
                <div className={cx("grid gap-2", usesWeight(eq) ? "grid-cols-2" : "grid-cols-1")}>
                  {usesWeight(eq) ? step(t("weight"), `${active.weight ?? 0} kg`, () => change(i, edit.set, { weight: Math.max(0, Math.round(((active.weight ?? 0) - stepFor(eq, gym)) * 100) / 100) }), () => change(i, edit.set, { weight: active.weight ? Math.round((active.weight + stepFor(eq, gym)) * 100) / 100 : usesPlates(eq) ? gym.barKg : stepFor(eq, gym) })) : null}
                  {step(isHold(i.spec.name) ? t("seconds") : t("reps"), String(active.reps), () => change(i, edit.set, { reps: Math.max(1, active.reps - (isHold(i.spec.name) ? 5 : 1)) }), () => change(i, edit.set, { reps: Math.min(100, active.reps + (isHold(i.spec.name) ? 5 : 1)) }))}
                </div>
                <div className="flex gap-2">
                  {sets.length < 8 ? chip(false, t("Add a set"), () => { const next = [...sets, sets.at(-1)!]; keep(i, next); if (isDone) save(i, next); }) : null}
                  {sets.length > 1 ? chip(false, t("Remove a set"), () => { setEdit(null); const next = sets.slice(0, -1); keep(i, next); if (isDone) save(i, next); }) : null}
                </div>
              </div>
            ) : null}

            {isOpen ? (
              <div className="mt-2.5 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {chip(swapping === i.key, t("Machine taken"), () => setSwapping(swapping === i.key ? null : i.key))}
                  {chip(false, t("Skip today"), () => { const next = [...skipped, i.spec.id]; setSkipped(next); persist({ skipped: next }); setOpen(null); })}
                  {ownerId === me ? chip(false, t("Hurts"), () => { if (!window.confirm(t("Stop suggesting {x}?", { x: i.spec.name }))) return; run(async () => { const r = await markHurts(me, i.spec.id, true); toast(t(r.error ?? r.message ?? ""), r.error ? { tone: "error" } : undefined); if (!r.error) { const next = [...skipped, i.spec.id]; setSkipped(next); persist({ skipped: next }); router.refresh(); } }); }) : null}
                </div>
                {swapping === i.key ? (
                  <ul className="space-y-1.5">
                    {others.map((a) => (
                      <li key={a.id}><button type="button" onClick={() => {
                        const added = extra.includes(i.spec.id);
                        const original = Object.entries(swaps).find(([, to]) => to === i.spec.id)?.[0] ?? i.spec.id;
                        if (added) { const next = extra.map((x) => (x === i.spec.id ? a.id : x)); setExtra(next); persist({ extra: next }); }
                        else { const next = { ...swaps, [original]: a.id }; setSwaps(next); persist({ swaps: next }); }
                        setSwapping(null); setOpen(a.id);
                      }} className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left text-[13.5px]"><span>{a.name}</span><span className="text-[12px] text-fg-muted">{t(EQUIPMENT_LABEL[a.equipment])}</span></button></li>
                    ))}
                    <li className="text-[12px] text-fg-muted">{t("For today only.")}</li>
                  </ul>
                ) : null}
                {ownerId === me ? <Input aria-label={t("Note for {x}", { x: i.spec.name })} placeholder={t("Note for next time (seat height, grip…)")} maxLength={200} defaultValue={data.notes[i.spec.id] ?? ""} onBlur={(e) => { const text = e.target.value.trim(); if (text !== (data.notes[i.spec.id] ?? "")) run(async () => { const r = await saveWorkoutPrefs(me, { note: { exerciseId: i.spec.id, text } }); if (r.error) toast(t(r.error), { tone: "error" }); else router.refresh(); }); }} /> : null}
              </div>
            ) : null}
          </section>
        );
      })}

      {data.logs.length ? <ul className={cx(card, "space-y-1 text-[13px]")}>{data.logs.map((l, k) => <li key={k}>✓ {l.title}{l.duration_minutes ? ` · ${t("{n} min", { n: l.duration_minutes })}` : ""}</li>)}</ul> : null}

      <section className="rounded-[22px] border border-dashed border-border p-3">
        <Input aria-label={t("Add an exercise you did")} placeholder={t("Add an exercise you did")} value={adding} onChange={(e) => setAdding(e.target.value)} />
        {adding.trim().length > 1 ? (
          <ul className="mt-2 space-y-1.5">
            {LIBRARY.filter((e) => adding.toLowerCase().split(/\s+/).every((w) => e.name.toLowerCase().includes(w)) && !items.some((x) => x.spec.id === e.id)).slice(0, 6).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => {
                  if (e.unit === "time") { setCardio(cardio === e.id ? null : e.id); return; }
                  const next = [...extra, e.id]; setExtra(next); setSkipped((s) => s.filter((x) => x !== e.id)); persist({ extra: next }); setAdding("");
                }} className="flex w-full justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left text-[13.5px]"><span>{e.name}</span><span className="text-[12px] text-fg-muted">{e.unit === "time" ? t("by time") : t(MUSCLE_LABEL[e.muscle])}</span></button>
                {cardio === e.id ? (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {[10, 20, 30, 45].map((m) => <Button key={m} size="sm" variant="secondary" disabled={pending} onClick={() => run(async () => {
                      try {
                        const r = await quickDone({ ownerId, date, kind: e.kind as QuickKind, title: e.name, minutes: m });
                        toast(t(r.error ?? r.message ?? "Done. Nice."), r.error ? { tone: "error" } : undefined);
                        if (!r.error) { setCardio(null); setAdding(""); router.refresh(); }
                      } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
                    })}>{t("{n} min", { n: m })}</Button>)}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {skipped.length ? <button type="button" onClick={() => { setSkipped([]); persist({ skipped: [] }); }} className="px-1 text-[12px] text-fg-muted underline">{t("Bring back {n} skipped", { n: skipped.length })}</button> : null}

      {ownerId === me && data.hurts.length ? (
        <section className={cx(card, "space-y-2 text-[13px]")}>
          <p><b>{t("Not suggested because they hurt")}</b></p>
          <div className="flex flex-wrap gap-2">
            {data.hurts.map((id) => <button key={id} type="button" disabled={pending} onClick={() => run(async () => { const r = await markHurts(me, id, false); toast(t(r.error ?? r.message ?? ""), r.error ? { tone: "error" } : undefined); if (!r.error) { const next = skipped.filter((x) => x !== id); setSkipped(next); persist({ skipped: next }); router.refresh(); } })} className="rounded-full bg-surface-2 px-3 py-1.5">{EXERCISE_BY_ID.get(id)?.name ?? id} · {t("Allow again")}</button>)}
          </div>
        </section>
      ) : null}

      {ownerId === me ? (
        <section className={card}>
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <span><b>{t("Your gym weights")}</b><span className="block text-[12px] text-fg-muted">{t("Bar {bar} kg · smallest plate {plate} kg · dumbbell steps {db} kg", { bar: gym.barKg, plate: gym.plateKg, db: gym.dumbbellKg })}</span></span>
            {chip(gymEdit, t("Change"), () => setGymEdit(!gymEdit))}
          </div>
          {gymEdit ? (
            <div className="mt-2 grid grid-cols-3 gap-2 text-[12px]">
              {([["barKg", "Bar kg"], ["plateKg", "Plate kg"], ["dumbbellKg", "Dumbbell step"]] as const).map(([k, l]) => <label key={k}>{t(l)}<Input type="number" inputMode="decimal" step="0.25" value={gymForm[k]} onChange={(e) => setGymForm({ ...gymForm, [k]: Number(e.target.value) })} /></label>)}
              <Button size="sm" className="col-span-3" disabled={pending} onClick={() => run(async () => { const r = await saveWorkoutPrefs(me, { gym: gymForm }); toast(t(r.error ?? r.message ?? ""), r.error ? { tone: "error" } : undefined); if (!r.error) { setGymEdit(false); router.refresh(); } })}>{t("Save")}</Button>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="sticky bottom-24 z-30 flex gap-2 pt-1">
        {left.length ? <Button className="flex-1 shadow-lg" onClick={allDone}>{logged.length ? t("Rest done as shown") : t("All done as shown")}</Button> : null}
        {logged.length ? <Button variant={left.length ? "secondary" : "primary"} className="flex-1 shadow-lg" onClick={openFinish}>{t("Finish workout")}</Button> : null}
      </div>
    </div>
  );
}
