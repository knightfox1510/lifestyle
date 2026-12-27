"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { ACTIVITIES, planTargets, type Activity, type Limit, type Person, type Setup, type Where } from "@/modules/recomp/plan";
import type { Equipment } from "@/modules/fitness/library";
import type { Cuisine, Diet } from "@/modules/recomp/meals";
import { savePlan } from "./actions";

const WHERE: [Where, string][] = [["gym", "Gym"], ["home", "Home"], ["outdoors", "Outdoors"], ["classes", "Classes"]];
const EQUIP: [Equipment, string][] = [["dumbbell", "Dumbbells"], ["band", "Resistance bands"], ["bar", "Pull-up bar"], ["kettlebell", "Kettlebell"], ["bench", "Bench"], ["mat", "Yoga mat"], ["barbell", "Barbell"], ["cardio", "Treadmill or cycle"]];
const ACT_LABEL: Record<Activity, string> = { walking: "Walking", running: "Running", cycling: "Cycling", swimming: "Swimming", badminton: "Badminton", cricket: "Cricket", football: "Football", tennis: "Tennis", yoga: "Yoga", dance: "Dance" };
const DIETS: [Diet, string][] = [["vegetarian", "Vegetarian"], ["eggetarian", "Vegetarian + eggs"], ["non_vegetarian", "Non-veg"], ["pescatarian", "Fish and eggs"], ["vegan", "Vegan"], ["jain", "Jain"], ["any", "Anything"]];
const CUISINES: [Cuisine, string][] = [["north", "North Indian"], ["south", "South Indian"], ["west", "Maharashtrian / Gujarati"]];
const LIMITS: [Limit, string][] = [["knee", "Knee"], ["back", "Lower back"], ["shoulder", "Shoulder"], ["wrist", "Wrist"]];

/** One-time setup (and "Change plan"): what they have, their numbers, and a live preview of the targets. */
export function PlanSetupForm({ ownerId, initialSetup, initialPerson, canFood, foodDefaults }: { ownerId: string; initialSetup: Setup | null; initialPerson: Person; canFood: boolean; foodDefaults: { diet: Diet; cuisines: Cuisine[] } }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [s, setS] = useState<Setup>(initialSetup ?? { goal: "lose", pace: 0.5, where: ["gym"], equipment: [], days: 4, minutes: 45, activities: ["walking"], limits: [], notes: "", diet: foodDefaults.diet, cuisines: foodDefaults.cuisines });
  const [p, setP] = useState<Person>(initialPerson);
  const [applyFood, setApplyFood] = useState(true);
  const preview = useMemo(() => (p.weightKg >= 30 ? planTargets(p, s) : null), [p, s]);
  const toggle = <K extends "where" | "equipment" | "activities" | "limits">(k: K, v: Setup[K][number]) =>
    setS((x) => ({ ...x, [k]: (x[k] as string[]).includes(v as string) ? (x[k] as string[]).filter((y) => y !== v) : [...(x[k] as string[]), v] }));
  const chip = (on: boolean, label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" aria-pressed={on} onClick={onClick} className={cx("min-h-10 rounded-full border px-3.5 text-sm", on ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2")}>
      {t(label)}
    </button>
  );
  const group = (title: string, children: React.ReactNode, hint?: string) => (
    <fieldset className="space-y-2 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
      <legend className="float-left mb-2 w-full text-sm font-semibold">{t(title)}</legend>
      <div className="clear-left flex flex-wrap gap-2">{children}</div>
      {hint ? <p className="text-xs text-fg-muted">{t(hint)}</p> : null}
    </fieldset>
  );
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const save = () =>
    start(async () => {
      const r = await savePlan(ownerId, { setup: s, person: p, applyFood });
      if (r.error) toast(r.error, { tone: "error" });
      else { toast(t("Plan saved.")); router.push("/body/plan"); router.refresh(); }
    });

  return (
    <div className="space-y-3">
      <fieldset className="grid grid-cols-2 gap-3 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
        <legend className="col-span-2 float-left mb-1 text-sm font-semibold">{t("About you")}</legend>
        <Field label={t("Weight now (kg)")}><Input type="number" inputMode="decimal" step="0.1" value={p.weightKg || ""} onChange={(e) => setP({ ...p, weightKg: Number(e.target.value) })} /></Field>
        <Field label={t("Goal weight (kg)")}><Input type="number" inputMode="decimal" step="0.1" value={p.targetKg ?? ""} onChange={(e) => setP({ ...p, targetKg: num(e.target.value) })} /></Field>
        <Field label={t("Height (cm)")}><Input type="number" inputMode="numeric" value={p.heightCm ?? ""} onChange={(e) => setP({ ...p, heightCm: num(e.target.value) })} /></Field>
        <Field label={t("Age")}><Input type="number" inputMode="numeric" value={p.age ?? ""} onChange={(e) => setP({ ...p, age: num(e.target.value) })} /></Field>
        <Field label={t("Sex (for the burn estimate)")}>
          <Select value={p.sex ?? ""} onChange={(e) => setP({ ...p, sex: (e.target.value || null) as Person["sex"] })}>
            <option value="">{t("Prefer not to say")}</option>
            <option value="female">{t("Female")}</option>
            <option value="male">{t("Male")}</option>
            <option value="other">{t("Other")}</option>
          </Select>
        </Field>
        <Field label={t("Steps a day now")}><Input type="number" inputMode="numeric" value={p.avgSteps ?? ""} placeholder="5000" onChange={(e) => setP({ ...p, avgSteps: num(e.target.value) })} /></Field>
      </fieldset>

      {group("Goal", (["lose", "recomp", "gain"] as const).map((g) => chip(s.goal === g, g === "lose" ? "Lose fat, keep muscle" : g === "recomp" ? "Both (recomp)" : "Build muscle", () => setS({ ...s, goal: g }), g)))}
      {s.goal === "lose" ? group("Pace", ([0.25, 0.5, 0.75] as const).map((v) => chip(s.pace === v, v === 0.25 ? "Gentle (0.25 kg a week)" : v === 0.5 ? "Steady (0.5 kg a week)" : "Faster (0.75 kg a week)", () => setS({ ...s, pace: v }), String(v))), "Steady suits most people: it keeps muscle and is easy to live with.") : null}
      {group("Where you train", WHERE.map(([v, l]) => chip(s.where.includes(v), l, () => toggle("where", v), v)))}
      {s.where.includes("home") ? group("Equipment at home", EQUIP.map(([v, l]) => chip(s.equipment.includes(v), l, () => toggle("equipment", v), v)), "Nothing ticked: bodyweight moves only.") : null}
      {group("Strength days a week", [2, 3, 4, 5, 6].map((d) => chip(s.days === d, t("{n} days", { n: d }), () => setS({ ...s, days: d }), String(d))))}
      {group("Time a session", [20, 30, 45, 60].map((m) => chip(s.minutes === m, t("{n} min", { n: m }), () => setS({ ...s, minutes: m }), String(m))))}
      {group("Activities you enjoy", ACTIVITIES.map((a) => chip(s.activities.includes(a), ACT_LABEL[a], () => toggle("activities", a), a)), "Used on your free days, so the plan fits how you like to move.")}
      {group("What you eat", DIETS.map(([v, l]) => chip((s.diet ?? "any") === v, l, () => setS({ ...s, diet: v }), v)))}
      {group("Cuisine you cook", CUISINES.map(([v, l]) => chip((s.cuisines ?? []).includes(v), l, () => setS({ ...s, cuisines: (s.cuisines ?? []).includes(v) ? (s.cuisines ?? []).filter((x) => x !== v) : [...(s.cuisines ?? []), v] }), v)), "Meals are suggested from these first; swap any of them.")}
      {group("Anything to work around?", LIMITS.map(([v, l]) => chip(s.limits.includes(v), l, () => toggle("limits", v), v)), "Moves that load these are swapped for safer ones. For pain or an injury, check with a doctor or physio.")}

      {preview ? (
        <section aria-label={t("Preview")} className="space-y-2 rounded-[20px] bg-accent p-4 text-accent-fg">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] opacity-85">{t("Your plan would be")}</p>
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            <p><strong className="block text-[20px]">{preview.kcal.toLocaleString()} kcal</strong>{t("you burn about {n}", { n: preview.maintenance.toLocaleString() })}</p>
            <p><strong className="block text-[20px]">{preview.protein} g</strong>{t("protein a day")}</p>
            <p><strong className="block text-[20px]">{preview.steps.toLocaleString()}</strong>{t("steps, built up slowly")}</p>
            <p><strong className="block text-[20px]">{preview.paceKg} kg</strong>{t("a week, {n} weeks to {kg} kg", { n: preview.weeks, kg: preview.blockTargetKg })}</p>
          </div>
          {preview.notes.map((n) => <p key={n} className="text-[12px] opacity-90">{n}</p>)}
          {!p.heightCm || !p.age || !p.sex ? <p className="text-[12px] opacity-90">{t("Add your height, age and sex for a closer estimate.")}</p> : null}
        </section>
      ) : <p className="text-sm text-fg-muted">{t("Add your weight to see the plan.")}</p>}

      {canFood ? (
        <label className="flex items-start gap-2 px-1 text-sm">
          <input type="checkbox" className="mt-1" checked={applyFood} onChange={(e) => setApplyFood(e.target.checked)} />
          <span>{t("Also set my Food targets (calories, protein, water) from this plan")}</span>
        </label>
      ) : null}
      <Button className="w-full" disabled={pending || !preview} onClick={save}>{pending ? "…" : initialSetup ? t("Update my plan") : t("Make my plan")}</Button>
    </div>
  );
}
