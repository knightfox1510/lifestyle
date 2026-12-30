"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { useSafeTransition } from "@/lib/use-safe";
import { removePromise, removeTreat, savePromise, saveTreat, saveVoice, saveWhy, tickPromise } from "@/app/(app)/motivation/actions";
import { setDayMode } from "@/app/(app)/body/plan/actions";
import type { Change, PromiseKind } from "@/modules/motivation/progress";
import type { Voice } from "@/modules/motivation/lines";

const VOICE_CARDS: { key: Voice; icon: string; name: string; sample: string }[] = [
  { key: "gentle", icon: "🌱", name: "Gentle", sample: "One small thing restarts it." },
  { key: "straight", icon: "🎯", name: "Straight talk", sample: "You planned it. Keep your word." },
  { key: "funny", icon: "😄", name: "Funny", sample: "The dumbbells asked about you." },
  { key: "numbers", icon: "📊", name: "Just numbers", sample: "Workouts: 1/3. 2 left." },
];

export function VoicePicker({ voice }: { voice: Voice }) {
  const t = useT();
  const { toast } = useToast();
  const [chosen, setChosen] = useState(voice);
  const [pending, start] = useSafeTransition();
  return (
    <div className="space-y-2" role="radiogroup" aria-label={t("How should Daybeat push you?")}>
      {VOICE_CARDS.map((v) => (
        <button key={v.key} type="button" role="radio" aria-checked={chosen === v.key} disabled={pending}
          onClick={() => start(async () => { const r = await saveVoice(v.key); if (r.error) toast(r.error, { tone: "error" }); else setChosen(v.key); })}
          className={cx("flex w-full gap-3 rounded-2xl border px-3.5 py-2.5 text-left", chosen === v.key ? "border-accent bg-accent-soft" : "border-border")}>
          <span aria-hidden>{v.icon}</span>
          <span><span className="block text-[15px] font-semibold">{t(v.name)}</span><span className="block text-[13px] text-fg-muted">“{t(v.sample)}”</span></span>
        </button>
      ))}
    </div>
  );
}

export function WhyForm({ why }: { why: string | null }) {
  const t = useT();
  return (
    <ActionForm action={saveWhy} className="space-y-2" key={why ?? ""}>
      <Input name="why" maxLength={200} defaultValue={why ?? ""} placeholder={t("I want to play with the kids without getting winded")} aria-label={t("Why you started")} />
      <Button size="sm">{t("Save")}</Button>
    </ActionForm>
  );
}

const PROMISE_PRESETS: { kind: PromiseKind; label: string; title: string; target: number }[] = [
  { kind: "walk", label: "Walks", title: "Walk after dinner", target: 4 },
  { kind: "gym", label: "Gym days", title: "Go to the gym", target: 3 },
  { kind: "protein", label: "Protein days", title: "Hit my protein", target: 5 },
  { kind: "custom", label: "My own (I tick it)", title: "", target: 4 },
];

export function PromiseForm({ current }: { current: { kind: PromiseKind; title: string; target: number } | null }) {
  const t = useT();
  const [kind, setKind] = useState<PromiseKind>(current?.kind ?? "walk");
  const [title, setTitle] = useState(current?.title ?? t("Walk after dinner"));
  const [target, setTarget] = useState(String(current?.target ?? 4));
  return (
    <ActionForm action={savePromise} className="grid grid-cols-2 gap-2">
      <Field label={t("What counts")}>
        <Select name="kind" value={kind} onChange={(e) => { const p = PROMISE_PRESETS.find((x) => x.kind === e.target.value)!; setKind(p.kind); setTitle(p.title ? t(p.title) : ""); setTarget(String(p.target)); }}>
          {PROMISE_PRESETS.map((p) => <option key={p.kind} value={p.kind}>{t(p.label)}</option>)}
        </Select>
      </Field>
      <Field label={t("Times this week")}><Input name="target" type="number" min={1} max={7} value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
      <Field label={t("Your promise")} className="col-span-2"><Input name="title" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Button size="sm" className="col-span-2 justify-self-start">{current ? t("Change the promise") : t("Make the promise")}</Button>
    </ActionForm>
  );
}

export type PromiseView = { title: string; target: number; kept: string[] };

export function PromiseCard({ promise, monday, today, editable = false }: { promise: PromiseView; monday: string; today: string; editable?: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${monday}T12:00:00Z`) + i * 86_400_000));
  const kept = new Set(promise.kept);
  const left = Math.max(0, promise.target - kept.size);
  const doneToday = kept.has(today);
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { const r = await fn(); if (r.error) toast(t(r.error), { tone: "error" }); });
  return (
    <Card className={cx("space-y-2", left === 0 && "is-done")}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{t("This week's promise")}</p>
      <p className="text-[17px] font-semibold">{promise.title}</p>
      <div className="flex gap-1.5">
        {days.map((d) => {
          const iso = d.toISOString().slice(0, 10);
          return (
            <span key={iso} className={cx("grid size-8 place-items-center rounded-full text-[12px] font-semibold", kept.has(iso) ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg-muted", iso === today && "ring-2 ring-accent/50")}>
              {kept.has(iso) ? <Check className="size-4" aria-label={t("Done")} /> : d.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "UTC" })}
            </span>
          );
        })}
      </div>
      <p className="text-[13px] text-fg-muted">{left === 0 ? t("Kept. Well done.") : t("{n} to go.", { n: left })}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={doneToday ? "ghost" : "secondary"} pending={pending} onClick={() => run(() => tickPromise(!doneToday))}>{doneToday ? t("Untick today") : t("Tick today")}</Button>
        {editable ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(removePromise)}>{t("Remove")}</Button> : null}
      </div>
    </Card>
  );
}

export type TreatView = { name: string; saved: number; goal: number; workouts: number };

export function TreatBar({ treat }: { treat: TreatView }) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <p className="text-[14px]">{t("Saving towards {name}", { name: treat.name })}</p>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-orange" style={{ width: `${Math.round((treat.saved / treat.goal) * 100)}%` }} /></div>
      <p className="text-[13px] text-fg-muted">{treat.saved >= treat.goal ? t("Earned. Go and get it.") : t("₹{saved} of ₹{goal}", { saved: treat.saved.toLocaleString("en-IN"), goal: treat.goal.toLocaleString("en-IN") })}</p>
    </div>
  );
}

export function TreatForm({ treat }: { treat: { name: string; goal: number; per: number } | null }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <div className="space-y-2">
      <ActionForm action={saveTreat} className="grid grid-cols-2 gap-2" key={treat?.name ?? ""}>
        <Field label={t("Treat")} className="col-span-2"><Input name="name" required maxLength={80} defaultValue={treat?.name ?? ""} placeholder={t("New running shoes")} /></Field>
        <Field label={t("It costs (₹)")}><Input name="goal" type="number" required min={1} defaultValue={treat?.goal ?? ""} /></Field>
        <Field label={t("Each workout adds (₹)")}><Input name="per" type="number" required min={1} defaultValue={treat?.per ?? ""} /></Field>
        <Button size="sm" className="col-span-2 justify-self-start">{t("Save")}</Button>
      </ActionForm>
      {treat ? <Button size="sm" variant="ghost" pending={pending} onClick={() => start(async () => { const r = await removeTreat(); if (r.error) toast(r.error, { tone: "error" }); })}>{t("Remove")}</Button> : null}
    </div>
  );
}

const REASONS: { label: string; mode: string }[] = [
  { label: "Work", mode: "short_on_time" },
  { label: "Sick", mode: "unwell" },
  { label: "Travel", mode: "travel" },
  { label: "Tired", mode: "easy" },
];

/** After a quiet spell: one small step, your own reason, and today's plan adjusted to what got in the way. */
export function ComebackCard({ quiet, comebacks, why, ownerId, today, plan }: { quiet: number; comebacks: number; why: string | null; ownerId: string; today: string; plan: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const chip = "pressable rounded-full bg-surface-2 px-3.5 py-2 text-[13px] font-semibold";
  return (
    <Card className="space-y-3">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{quiet >= 2 ? t("Welcome back") : t("Yesterday slipped")}</p>
        <p className="text-[17px] font-semibold">{t("Pick the smallest thing. Doing it counts.")}</p>
      </div>
      {why ? <p className="rounded-2xl bg-accent-soft px-3.5 py-2.5 text-[14px]">“{why}”<span className="block text-[12px] text-fg-muted">{t("Your words")}</span></p> : null}
      <div className="flex flex-wrap gap-2">
        <Link href="/my-body" className={cx(chip, "!bg-accent !text-accent-fg")}>{t("10-minute walk")}</Link>
        <Link href="/my-body/workout" className={chip}>{t("Just 3 exercises")}</Link>
        <Link href="/food?add=1" className={chip}>{t("Just log a meal")}</Link>
      </div>
      {plan ? (
        <div>
          <p className="mb-1.5 text-[13px] text-fg-muted">{t("What got in the way? Today's plan adjusts.")}</p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r.mode} type="button" disabled={pending} className={chip}
                onClick={() => start(async () => { const res = await setDayMode(ownerId, today, r.mode); if (res.error) toast(res.error, { tone: "error" }); else { toast(t("Today's plan is adjusted.")); router.refresh(); } })}>
                {t(r.label)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {comebacks > 0 ? <p className="text-[13px] text-fg-muted">{comebacks === 1 ? t("You've come back after a gap once in the last 3 months.") : t("You've come back after a gap {n} times in the last 3 months.", { n: comebacks })}</p> : null}
    </Card>
  );
}

export function ProofCard({ proof }: { proof: Change[] }) {
  const t = useT();
  const n = (v: number) => v.toLocaleString("en-IN");
  return (
    <Card>
      <p className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{t("Then → now, last 8 weeks")}</p>
      <ul className="divide-y divide-border">
        {proof.map((c) => (
          <li key={c.label} className="flex items-center justify-between gap-3 py-2 text-[14px]">
            <span className="min-w-0 truncate">{t(c.label)}</span>
            <span className="shrink-0 tabular-nums"><span className="text-fg-muted">{n(c.from)}{c.unit ? ` ${c.unit}` : ""}</span> → <strong className="text-accent">{n(c.to)}{c.unit ? ` ${c.unit}` : ""}</strong></span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
