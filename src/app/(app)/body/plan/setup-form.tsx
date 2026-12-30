"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { ACTIVITIES, planTargets, type Activity, type Limit, type Person, type Setup, type Where } from "@/modules/recomp/plan";
import type { Equipment } from "@/modules/fitness/library";
import type { Cuisine, Diet } from "@/modules/recomp/meals";
import { savePlan } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const WHERE: [Where, string][] = [["gym", "Gym"], ["home", "Home"], ["outdoors", "Outdoors"], ["classes", "Classes"]];
const EQUIP: [Equipment, string][] = [["dumbbell", "Dumbbells"], ["band", "Resistance bands"], ["bar", "Pull-up bar"], ["kettlebell", "Kettlebell"], ["bench", "Bench"], ["mat", "Yoga mat"], ["barbell", "Barbell"], ["cardio", "Treadmill or cycle"]];
const ACT_LABEL: Record<Activity, string> = { walking: "Walking", running: "Running", cycling: "Cycling", swimming: "Swimming", badminton: "Badminton", cricket: "Cricket", football: "Football", tennis: "Tennis", yoga: "Yoga", dance: "Dance" };
const DIETS: [Diet, string][] = [["vegetarian", "Vegetarian"], ["eggetarian", "Vegetarian + eggs"], ["non_vegetarian", "Non-veg"], ["pescatarian", "Fish and eggs"], ["vegan", "Vegan"], ["jain", "Jain"], ["any", "Anything"]];
const CUISINES: [Cuisine, string][] = [["north", "North Indian"], ["south", "South Indian"], ["west", "Maharashtrian / Gujarati"]];
const LIMITS: [Limit, string][] = [["knee", "Knee"], ["back", "Lower back"], ["shoulder", "Shoulder"], ["wrist", "Wrist"]];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMES: [NonNullable<Setup["time"]>, string][] = [["morning", "Morning"], ["lunch", "Around lunch"], ["evening", "Evening"], ["any", "Any time"]];
/** The parts of the setup that can be changed on their own. */
export type SetupPart = "you" | "schedule" | "training" | "food";

/** One-time setup (and "Change plan"): what they have, their numbers, and a live preview of the targets. */
export function PlanSetupForm({ edited = false, ownerId, initialSetup, initialPerson, canFood, foodDefaults, only = null }: { ownerId: string; initialSetup: Setup | null; initialPerson: Person; canFood: boolean; foodDefaults: { diet: Diet; cuisines: Cuisine[] }; /** Change just this part (the rest stays as it is). */ only?: SetupPart | null ; edited?: boolean}) {
  const show = (part: SetupPart) => !only || only === part;
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [s, setS] = useState<Setup>(initialSetup ?? { goal: "lose", pace: 0.5, where: ["gym"], equipment: [], days: 4, trainDays: [0, 1, 3, 4], minutes: 45, time: "evening", activities: ["walking"], limits: [], notes: "", diet: foodDefaults.diet, cuisines: foodDefaults.cuisines });
  const gymOnly = s.where.includes("gym") && !s.where.includes("home");
  const closed = new Set(gymOnly ? s.closedDays ?? [] : []);
  const days = (s.trainDays ?? []).filter((d) => !closed.has(d));
  // Picking days sets how many; between 2 and 6.
  const toggleDay = (d: number) => setS((x) => {
    const cur = x.trainDays ?? [];
    const next = cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d].sort();
    return next.length > 6 ? x : { ...x, trainDays: next, days: Math.max(2, Math.min(6, next.length)) };
  });
  const toggleIn = (k: "vegDays" | "fastDays" | "drinkDays", d: number) =>
    setS((x) => ({ ...x, [k]: (x[k] ?? []).includes(d) ? (x[k] ?? []).filter((y) => y !== d) : [...(x[k] ?? []), d].sort() }));
  const toggleClosed = (d: number) => setS((x) => {
    const cur = x.closedDays ?? [];
    const closedNext = cur.includes(d) ? cur.filter((y) => y !== d) : [...cur, d].sort();
    if (x.where.includes("home")) return { ...x, closedDays: closedNext };
    // A session on a day that just closed moves to the nearest free open day, so the week keeps its sessions.
    const train = [...(x.trainDays ?? [])];
    const i = train.indexOf(d);
    if (i >= 0 && closedNext.includes(d)) {
      const alt = [1, -1, 2, -2, 3, -3].map((k) => (d + k + 7) % 7).find((y) => !closedNext.includes(y) && !train.includes(y));
      if (alt === undefined) train.splice(i, 1); else train[i] = alt;
    }
    return { ...x, closedDays: closedNext, trainDays: train.sort() };
  });
  const [p, setP] = useState<Person>(initialPerson);
  const [applyFood, setApplyFood] = useState(true);
  const [keep, setKeep] = useState(true);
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
      const r = await savePlan(ownerId, { setup: { ...s, trainDays: days, days: Math.max(2, Math.min(6, days.length)) }, person: p, applyFood, keepEdits: keep });
      if (r.error) toast(r.error, { tone: "error" });
      else { toast(t("Plan saved.")); router.push("/body/plan"); router.refresh(); }
    });

  return (
    <div className="space-y-3">
      {show("you") ? <><fieldset className="grid grid-cols-2 gap-3 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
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
      {s.goal === "lose" ? group("Pace", ([0.25, 0.5, 0.75] as const).map((v) => chip(s.pace === v, v === 0.25 ? "Gentle (0.25 kg a week)" : v === 0.5 ? "Steady (0.5 kg a week)" : "Faster (0.75 kg a week)", () => setS({ ...s, pace: v }), String(v))), "Steady suits most people: it keeps muscle and is easy to live with.") : null}</> : null}
      {show("training") || show("schedule") ? group("Where you train", WHERE.map(([v, l]) => chip(s.where.includes(v), l, () => toggle("where", v), v))) : null}
      {show("training") && s.where.includes("home") ? group("Equipment at home", EQUIP.map(([v, l]) => chip(s.equipment.includes(v), l, () => toggle("equipment", v), v)), "Nothing ticked: bodyweight moves only.") : null}
      {show("schedule") && s.where.includes("gym") ? group("Gym closed on", WEEKDAYS.map((l, d) => chip((s.closedDays ?? []).includes(d), l, () => toggleClosed(d), `c${d}`)), gymOnly ? "No gym session lands on these days." : "On these days the session is a home one.") : null}
      {show("schedule") ? group("Strength days", WEEKDAYS.map((l, d) => (
        <button key={`d${d}`} type="button" aria-pressed={days.includes(d)} disabled={closed.has(d)} onClick={() => toggleDay(d)} className={cx("min-h-10 min-w-12 rounded-full border px-3 text-sm disabled:opacity-40", days.includes(d) ? "border-accent bg-accent-soft font-semibold" : "border-border bg-surface hover:bg-surface-2")}>{t(l)}</button>
      )), days.length < 2 ? "Pick at least two days." : t("{n} days a week. Rest and walks fill the others.", { n: days.length })) : null}
      {show("schedule") ? group("When you like to train", TIMES.map(([v, l]) => chip((s.time ?? "any") === v, l, () => setS({ ...s, time: v }), v)), "Used to place sessions around your meetings and meals.") : null}
      {show("schedule") ? (
        <fieldset className="grid grid-cols-2 gap-3 rounded-[20px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
          <legend className="col-span-2 float-left mb-1 text-sm font-semibold">{t("Your usual day")}</legend>
          <Field label={t("Wake up")}><Input type="time" value={s.wakeAt ?? "07:00"} onChange={(e) => setS({ ...s, wakeAt: e.target.value || undefined })} /></Field>
          <Field label={t("Bed")}><Input type="time" value={s.bedAt ?? "23:00"} onChange={(e) => setS({ ...s, bedAt: e.target.value || undefined })} /></Field>
          {s.where.includes("gym") ? <>
            <Field label={t("Gym opens")}><Input type="time" value={s.gymOpen ?? ""} onChange={(e) => setS({ ...s, gymOpen: e.target.value || undefined })} /></Field>
            <Field label={t("Gym closes")}><Input type="time" value={s.gymClose ?? ""} onChange={(e) => setS({ ...s, gymClose: e.target.value || undefined })} /></Field>
          </> : null}
          <p className="col-span-2 text-xs text-fg-muted">{t("Body → Overview plans your meals, walks and session around these and your meetings.")}</p>
        </fieldset>
      ) : null}
      {show("schedule") ? group("Time a session", [20, 30, 45, 60].map((m) => chip(s.minutes === m, t("{n} min", { n: m }), () => setS({ ...s, minutes: m }), String(m)))) : null}
      {show("training") ? group("Activities you enjoy", ACTIVITIES.map((a) => chip(s.activities.includes(a), ACT_LABEL[a], () => toggle("activities", a), a)), "Used on your free days, so the plan fits how you like to move.") : null}
      {show("food") ? group("What you eat", DIETS.map(([v, l]) => chip((s.diet ?? "any") === v, l, () => setS({ ...s, diet: v }), v))) : null}
      {show("food") ? group("No non-veg on", WEEKDAYS.map((l, d) => chip((s.vegDays ?? []).includes(d), l, () => toggleIn("vegDays", d), `v${d}`)), "No meat, fish or eggs on these days: the meals and protein ideas follow.") : null}
      {show("food") ? group("Fasting on", WEEKDAYS.map((l, d) => chip((s.fastDays ?? []).includes(d), l, () => toggleIn("fastDays", d), `f${d}`)), "Vrat meals on these days: sabudana, rajgira, samak, paneer, curd and fruit; no grains or pulses.") : null}
      {show("food") ? group("Drinks on", WEEKDAYS.map((l, d) => chip((s.drinkDays ?? []).includes(d), l, () => toggleIn("drinkDays", d), `a${d}`)), "Any other day, pick \"Drinks tonight\" under \"Today is different?\".") : null}
      {show("food") && (s.drinkDays?.length ?? 0) > 0 ? group("How many drinks, usually", [1, 2, 3, 4].map((n) => chip((s.drinks ?? 2) === n, t("{n} drinks", { n }), () => setS({ ...s, drinks: n }), `n${n}`)), t("About {k} kcal set aside from the meals that day; protein stays the same.", { k: (s.drinks ?? 2) * 150 })) : null}
      {show("food") ? group("Cuisine you cook", CUISINES.map(([v, l]) => chip((s.cuisines ?? []).includes(v), l, () => setS({ ...s, cuisines: (s.cuisines ?? []).includes(v) ? (s.cuisines ?? []).filter((x) => x !== v) : [...(s.cuisines ?? []), v] }), v)), "Meals are suggested from these first; swap any of them.") : null}
      {show("training") ? group("Anything to work around?", LIMITS.map(([v, l]) => chip(s.limits.includes(v), l, () => toggle("limits", v), v)), "Moves that load these are swapped for safer ones. For pain or an injury, check with a doctor or physio.") : null}

      {preview && (!only || only === "you") ? (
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
      ) : !preview ? <p className="text-sm text-fg-muted">{t("Add your weight to see the plan.")}</p> : null}

      {canFood ? (
        <label className="flex items-start gap-2 px-1 text-sm">
          <input type="checkbox" className="mt-1" checked={applyFood} onChange={(e) => setApplyFood(e.target.checked)} />
          <span>{t("Also set my Food targets (calories, protein, water) from this plan")}</span>
        </label>
      ) : null}
      {edited ? (
        <label className="flex items-start gap-2 px-1 text-sm">
          <input type="checkbox" className="mt-1" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span>{t("Keep the exercises I changed myself")}</span>
        </label>
      ) : null}
      <Button className="w-full" disabled={pending || !preview || (show("schedule") && days.length < 2)} onClick={save}>{pending ? "…" : initialSetup ? t("Update my plan") : t("Make my plan")}</Button>
    </div>
  );
}
