"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gauge } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { detectMeasured, targetWeight } from "@/modules/goals/measured";
import { saveBodyGoals } from "@/app/(app)/body/actions";
import { deleteGoal } from "@/app/(app)/plan/actions";
import { useSafeTransition } from "@/lib/use-safe";

export type MeasuredContext = {
  ownerId: string;
  currentWeight: number | null;
  /** The weight goal you already have, if any. */
  weightGoal: { target: number; date: string | null; bodyFat: number | null } | null;
  /** Which features are on, so the hint only offers what works. */
  on: { body: boolean; fitness: boolean; food: boolean };
};

/**
 * Under a Plan goal's title: when it's really something the app measures (weight, workouts a week, protein,
 * water, sleep), say so and offer the measured kind. A hand-ticked "Lose 6 kg" never sees your weigh-ins; a
 * weight goal moves by itself and still shows in Plan. With `planGoalId`, for a goal already saved: switch, then
 * remove the hand-ticked copy.
 */
export function MeasuredHint({ title, ctx, planGoalId, onDone }: { title: string; ctx: MeasuredContext; planGoalId?: string; onDone?: () => void }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const m = detectMeasured(title);
  const suggested = m?.kind === "weight" ? targetWeight(m, ctx.currentWeight) : null;
  const [kg, setKg] = useState<string>("");
  const [date, setDate] = useState<string>("");
  if (!m || dismissed === m.kind) return null;

  const box = (body: React.ReactNode, actions: React.ReactNode) => (
    <div role="note" className="space-y-2.5 rounded-2xl bg-accent-soft p-3.5 text-[14px] [animation:toast-in_.25s_ease-out]">
      <p className="flex gap-2"><Gauge className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span>{body}</span></p>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {!saved ? <button type="button" onClick={() => setDismissed(m.kind)} className="px-1 text-[13px] text-fg-muted hover:text-fg">{planGoalId ? t("Keep it as it is") : t("Keep it as a plan goal")}</button> : null}
      </div>
    </div>
  );
  const removePlanCopy = planGoalId ? (
    <Button type="button" size="sm" variant="secondary" pending={pending} onClick={() => start(async () => { await deleteGoal(planGoalId); })}>{t("Remove this plan goal")}</Button>
  ) : null;
  const turnOn = (feature: string) => box(
    t("This is something Daybeat can measure for you, with {feature}. It's switched off for you.", { feature }),
    <Link href="/settings/features" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Turn it on")}</Link>,
  );

  if (m.kind === "weight") {
    if (!ctx.on.body) return turnOn(t("Body"));
    if (saved) {
      return box(
        t("Done: your weight goal now moves by itself with each weigh-in, here in Plan and on Body."),
        <>
          <Link href="/body" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Log a weigh-in")}</Link>
          {removePlanCopy}
        </>,
      );
    }
    const target = kg || (suggested !== null ? String(suggested) : "");
    const save = (to: string = target) => start(async () => {
      const f = new FormData();
      f.set("ownerId", ctx.ownerId);
      if (ctx.currentWeight !== null) f.set("start_weight_kg", String(ctx.currentWeight));
      f.set("target_weight_kg", to);
      f.set("target_date", date || ctx.weightGoal?.date || "");
      // Keep a body-fat target you already set.
      if (ctx.weightGoal?.bodyFat != null) f.set("target_body_fat_pct", String(ctx.weightGoal.bodyFat));
      f.set("milestones", "");
      const r = await saveBodyGoals(null, f);
      if (r.error) { toast(r.error, { tone: "error" }); return; }
      toast(t("Weight goal saved"));
      setSaved(true);
      router.refresh();
      onDone?.();
    });
    if (ctx.weightGoal) {
      // Already tracked: the hand-ticked copy is the thing to drop. Changing the target is the explicit extra.
      const differs = suggested !== null && Math.abs(suggested - ctx.weightGoal.target) >= 0.5;
      return box(
        t("You already have a weight goal: {kg} kg. It moves by itself with each weigh-in and shows in Plan, so this one isn't needed.", { kg: ctx.weightGoal.target }),
        <>
          {planGoalId ? <Button type="button" size="sm" pending={pending} onClick={() => start(async () => { await deleteGoal(planGoalId); })}>{t("Remove this plan goal")}</Button> : <Link href="/body" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("See my weight goal")}</Link>}
          {differs ? <Button type="button" size="sm" variant="secondary" pending={pending} onClick={() => save(String(suggested))}>{t("Change it to {kg} kg", { kg: suggested! })}</Button> : null}
        </>,
      );
    }
    return box(
      t("This sounds like a weight goal. A plan goal is ticked off by hand and never sees your weigh-ins. A weight goal moves by itself every time you weigh in, and shows here in Plan too."),
      <>
        <label className="flex items-center gap-1.5 text-[13px]">
          {t("Target")}
          <Input value={target} onChange={(e) => setKg(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }} inputMode="decimal" className="!h-9 w-20" aria-label={t("Target weight (kg)")} /> kg
        </label>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="!h-9 w-40" aria-label={t("By when")} />
        <Button type="button" size="sm" pending={pending} disabled={!Number(target)} onClick={() => save()}>{t("Track it with my weigh-ins")}</Button>
      </>,
    );
  }
  if (m.kind === "workouts") {
    if (!ctx.on.fitness) return turnOn(t("Workouts"));
    return box(
      t("Make this a weekly workout target: every workout and lifting session you log counts towards it by itself, and it shows here in Plan."),
      <><Link href="/targets#workouts" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Set a weekly target")}</Link>{removePlanCopy}</>,
    );
  }
  if (m.kind === "protein") {
    if (!ctx.on.food) return turnOn(t("Food diary"));
    return box(
      t("Make this your protein target: the meals you log count towards it by itself, and it shows here in Plan."),
      <><Link href="/targets#food" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Set my protein target")}</Link>{removePlanCopy}</>,
    );
  }
  if (m.kind === "water") {
    return box(
      t("Make this your water target: it fills the water ring on Today as you log."),
      <><Link href="/targets#water" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Set my water target")}</Link>{removePlanCopy}</>,
    );
  }
  return box(
    t("Log hours slept in the daily check-in (or connect a band) and your sleep trend fills in by itself. You can keep this goal for the steps."),
    <Link href="/checkin" className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-medium text-accent-fg">{t("Open the check-in")}</Link>,
  );
}
