"use server";

import { z } from "zod";
import { errorMessage, refreshModule, requireWrite } from "@/lib/guards";
import { getSession } from "@/lib/session";
import type { ActionResult } from "@/lib/types";
import { zonedIso } from "@/lib/dates";

const MODULE = "body_recomp";
const blank = (v: unknown) => (v === "" || v == null ? null : v);
const n = (min: number, max: number) => z.preprocess(blank, z.coerce.number().min(min).max(max).nullable());
const int = (min: number, max: number) => z.preprocess(blank, z.coerce.number().int().min(min).max(max).nullable());

const metricSchema = z.object({
  ownerId: z.uuid(),
  measured_at: z.preprocess(blank, z.iso.datetime({ offset: true }).nullable()),
  weight_kg: n(20, 350),
  body_fat_pct: n(2, 75),
  waist_cm: n(30, 250),
  hip_cm: n(30, 250),
  chest_cm: n(30, 250),
  arm_cm: n(10, 80),
  thigh_cm: n(20, 120),
  resting_hr: int(25, 220),
  bp_systolic: int(60, 260),
  bp_diastolic: int(30, 160),
  blood_glucose_mgdl: int(20, 600),
  glucose_context: z.preprocess(blank, z.enum(["fasting", "post_meal", "random"]).nullable()),
  notes: z.preprocess(blank, z.string().trim().max(500).nullable()),
});

export async function logBodyMetric(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = metricSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const { ownerId, measured_at, ...values } = parsed.data;
  if (Object.entries(values).every(([k, v]) => v === null || k === "notes" || k === "glucose_context")) return { error: "Enter at least one measurement." };
  if ((values.bp_systolic === null) !== (values.bp_diastolic === null)) return { error: "Enter both blood pressure numbers." };
  try {
    const session = await requireWrite(MODULE, ownerId);
    const { error } = await session.supabase.from("body_metrics").insert({
      ...values,
      glucose_context: values.blood_glucose_mgdl === null ? null : values.glucose_context,
      measured_at: measured_at ?? new Date().toISOString(),
      owner_id: ownerId,
      created_by: session.userId,
      household_id: session.household.id,
    });
    if (error) return { error: "Couldn't save." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  return { ok: true, message: "Saved." };
}

export async function deleteBodyMetric(id: string): Promise<ActionResult> {
  const session = await getSession();
  const { data: rows, error } = await session.supabase.from("body_metrics").delete().eq("id", id).eq("owner_id", session.userId).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refreshModule("/body");
  return { ok: true };
}

const goalsSchema = z.object({
  ownerId: z.uuid(),
  start_weight_kg: n(20, 350),
  target_weight_kg: n(20, 350),
  target_date: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  target_body_fat_pct: n(2, 75),
  milestones: z.array(z.number().min(20).max(350)).max(20),
});

export async function saveBodyGoals(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = goalsSchema.safeParse({
    ...Object.fromEntries(form),
    milestones: String(form.get("milestones") ?? "")
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number),
  });
  if (!parsed.success) return { error: "Check the numbers (milestones are weights separated by commas)." };
  const { ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(MODULE, ownerId);
    const { error } = await session.supabase
      .from("body_goals")
      .upsert({ ...values, milestones: [...new Set(values.milestones)].sort((a, b) => b - a), owner_id: ownerId, household_id: session.household.id }, { onConflict: "owner_id" });
    if (error) return { error: "Couldn't save goals." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  return { ok: true, message: "Goal saved." };
}

const basicsSchema = z.object({
  ownerId: z.uuid(),
  height_cm: z.preprocess(blank, z.coerce.number().min(50).max(250).nullable()),
  sex: z.preprocess(blank, z.enum(["female", "male", "other"]).nullable()),
  date_of_birth: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
});

/** Height, sex and date of birth (kept in the medical profile) for BMI and calorie estimates. */
export async function saveBodyBasics(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = basicsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the height (cm) and date." };
  const { ownerId, ...values } = parsed.data;
  const patch = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null));
  if (!Object.keys(patch).length) return { error: "Nothing to save." };
  try {
    const session = await getSession();
    if (!session.isModuleEnabled("medical_records")) return { error: "Turn on Medical records in Settings → Household; height is kept in the medical profile." };
    if (session.accessTo("medical_records", ownerId) !== "write") return { error: "You can't edit their profile." };
    const { data: existing } = await session.supabase.from("medical_profiles").select("owner_id").eq("owner_id", ownerId).maybeSingle();
    const { error } = existing
      ? await session.supabase.from("medical_profiles").update(patch).eq("owner_id", ownerId)
      : ownerId === session.userId
        ? await session.supabase.from("medical_profiles").insert({ ...patch, owner_id: ownerId })
        : { error: { message: "only-they" } };
    if (error) return { error: error.message === "only-they" ? "Only they can start their profile. Ask them to add their height." : "Couldn't save." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  refreshModule("/medical");
  return { ok: true, message: "Saved." };
}

/** Fix a weigh-in or measurement: its date/time and any of the numbers. */
export async function updateBodyMetric(id: string, ownerId: string, input: Record<string, unknown>): Promise<ActionResult> {
  const { when, ...rest } = input;
  const parsed = metricSchema.omit({ ownerId: true, measured_at: true }).safeParse(Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v == null ? "" : String(v)])));
  if (!parsed.success) return { error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const values = parsed.data;
  if (Object.entries(values).every(([k, v]) => v === null || k === "notes" || k === "glucose_context")) return { error: "Enter at least one measurement." };
  if ((values.bp_systolic === null) !== (values.bp_diastolic === null)) return { error: "Enter both blood pressure numbers." };
  try {
    const session = await requireWrite(MODULE, ownerId);
    const w = typeof when === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(when) ? zonedIso(when.slice(0, 10), when.slice(11, 16), session.profile.timezone) : null;
    if (w && Date.parse(w) > Date.now() + 5 * 60_000) return { error: "That time is in the future." };
    const { data, error } = await session.supabase
      .from("body_metrics")
      .update({ ...values, glucose_context: values.blood_glucose_mgdl === null ? null : values.glucose_context, ...(w ? { measured_at: w } : {}) })
      .eq("id", id)
      .eq("owner_id", ownerId)
      .select("id");
    if (error || !data?.length) return { error: "Couldn't save the changes." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refreshModule("/body");
  return { ok: true, message: "Saved." };
}
