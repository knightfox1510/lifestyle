"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { deleteWorkout } from "@/app/(app)/fitness/actions";
import { editWorkout } from "@/app/(app)/fitness/log-actions";
import { TreadmillEditor, ready } from "@/components/workout/treadmill-editor";
import { treadmillKm, type Segment, type Treadmill } from "@/modules/fitness/treadmill";
import { clock } from "@/modules/recomp/schedule";
import type { LoggedWorkout } from "@/modules/fitness/log";
import { useSafeTransition } from "@/lib/use-safe";

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const field = "w-full rounded-xl border border-border bg-bg px-3 py-2 text-[14px]";

/** A day's logged workouts: tap one to change its time or minutes, or remove it. */
export function WorkoutLogCard({ title, items, addHref, lifted = false, liftedAt = null }: { title: string; items: LoggedWorkout[]; addHref: string | null; /** Sets logged with no finished gym session to show. */ lifted?: boolean; /** When the first of those sets was logged, and the minutes to the last. */ liftedAt?: { at: number; minutes: number } | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState("");
  const [parts, setParts] = useState<Segment[] | null>(null);
  const count = items.length + (lifted ? 1 : 0);
  const run = (f: () => Promise<{ error?: string }>) => start(async () => {
    try {
      const r = await f();
      if (r.error) return void toast(t(r.error), { tone: "error" });
      setOpen(null);
      setAsked(null);
      router.refresh();
    } catch { toast(t("No signal. Try again when you're back online."), { tone: "error" }); }
  });
  const detail = (m: Treadmill) => {
    const one = (s: Segment) => [t("{n} km/h", { n: s.speed }), s.incline ? t("{n}% incline", { n: s.incline }) : null].filter(Boolean).join(", ");
    return [t("{n} km", { n: treadmillKm(m.segments) }), m.segments.length === 1 ? one(m.segments[0]) : m.segments.map((s) => `${t("{n} min", { n: s.minutes })} ${one(s)}`).join(" → "), m.kcal ? t("about {n} kcal", { n: m.kcal }) : null].filter(Boolean).join(" · ");
  };
  return (
    <section id="workouts" aria-label={title} className="scroll-mt-20 space-y-2 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold">{title}</h2>
        {count ? <span className="text-[12px] text-fg-muted">{t("{n} done", { n: count })}</span> : null}
      </div>
      {count ? null : <p className="text-[13px] text-fg-muted">{t("Nothing logged yet.")}</p>}
      <ul className="space-y-2">
        {lifted ? <li className="text-[14px]">✓ <Link href="/my-body/workout" className="underline">{t("Lifting")}</Link>{liftedAt ? <span className="text-[12.5px] tabular-nums text-fg-muted"> · {[clock(liftedAt.at), liftedAt.minutes >= 5 ? t("{n} min", { n: liftedAt.minutes }) : null].filter(Boolean).join(" · ")}</span> : null}</li> : null}
        {items.map((x) => (
          <li key={x.id} className="space-y-2">
            <div className="flex items-center gap-2 text-[14px]">
              <span aria-hidden>✓</span>
              <span className="min-w-0 flex-1 truncate">{x.title}{x.band ? <span aria-hidden className="text-fg-muted"> · ⌚</span> : null}</span>
              <button type="button" aria-expanded={open === x.id} aria-label={t("Edit {x}", { x: x.title })} onClick={() => { setOpen(open === x.id ? null : x.id); setAsked(null); setTime(x.time ?? ""); setMinutes(x.minutes ? String(x.minutes) : ""); setParts(x.treadmill?.segments ?? null); }} className="rounded-full bg-surface-2 px-3 py-1.5 text-[12.5px] tabular-nums">
                {[x.time ? clock(toMin(x.time)) : null, x.minutes ? t("{n} min", { n: x.minutes }) : null].filter(Boolean).join(" · ") || t("Edit")}
              </button>
              {asked === x.id ? (
                <button type="button" disabled={pending} onClick={() => run(() => deleteWorkout(x.id))} className="rounded-full bg-danger px-3 py-1.5 text-[12.5px] font-semibold text-white">{t("Remove?")}</button>
              ) : (
                <button type="button" aria-label={t("Remove {x}", { x: x.title })} onClick={() => setAsked(x.id)} className="grid size-8 place-items-center rounded-full text-fg-muted"><X className="size-4" aria-hidden /></button>
              )}
            </div>
            {x.treadmill ? <p className="pl-6 text-[12px] tabular-nums text-fg-muted">{detail(x.treadmill)}</p> : null}
            {open === x.id ? (
              <form className={parts ? "space-y-2" : "grid grid-cols-[1fr_1fr_auto] items-end gap-2"} onSubmit={(e) => { e.preventDefault(); run(() => editWorkout({ id: x.id, time: time || null, minutes: parts ? null : minutes ? Number(minutes) : null, ...(parts ? { treadmill: parts.map(ready) } : {}) })); }}>
                <label className="text-[12px] text-fg-muted">{t("Started at")}<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} /></label>
                {parts ? <TreadmillEditor value={parts} onChange={setParts} /> : <label className="text-[12px] text-fg-muted">{t("Minutes")}<input type="number" inputMode="numeric" min={1} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} className={field} /></label>}
                <button type="submit" disabled={pending} className="rounded-xl bg-accent px-4 py-2 text-[13px] font-bold text-accent-fg">{t("Save")}</button>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
      {addHref ? <Link href={addHref} className="block rounded-xl bg-accent px-4 py-2.5 text-center text-[14px] font-bold text-accent-fg">+ {t("Add workout")}</Link> : null}
    </section>
  );
}
