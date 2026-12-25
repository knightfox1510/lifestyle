"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { extractedEventSchema } from "@/lib/ai/schemas";
import { labResultSchema } from "@/lib/ai/phase2-schemas";
import { computeFlag } from "@/modules/medical/labs";
import { DOC_TYPES, MEDICAL_CATEGORIES, SEVERITIES, type ActionResult } from "@/lib/types";
import { todayIn } from "@/lib/dates";
import { errorMessage } from "@/lib/guards";
import { TEST_KINDS, nextAfterDone } from "@/modules/medical/planned";

const MODULE = "medical_records";
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();
const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Invalid date")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

async function requireWrite(ownerId: string) {
  const session = await getSession();
  if (!session.isModuleEnabled(MODULE)) throw new Error("Medical records are turned off for this household");
  if (session.accessTo(MODULE, ownerId) !== "write") throw new Error("You don't have permission to change these records");
  return session;
}

function refresh() {
  revalidatePath("/medical", "layout");
  revalidatePath("/");
}

// ---------------------------------------------------------------- events ----

const eventSchema = z
  .object({
    ownerId: z.uuid(),
    category: z.enum(MEDICAL_CATEGORIES),
    title: z.string().trim().min(1, "Add a title").max(200),
    details: optionalText(4000),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date"),
    end_date: optionalDate,
    ongoing: z.coerce.boolean().optional().default(false),
    severity: z.enum(SEVERITIES).or(z.literal("")).transform((v) => (v === "" ? null : v)).optional(),
    dosage: optionalText(120),
    frequency: optionalText(120),
    related_event_id: z.uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)).optional(),
    include_in_ai: z.coerce.boolean().optional().default(false),
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, { message: "End date is before start date" });

export async function addMedicalEvent(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(form);
  const parsed = eventSchema.safeParse({ ...raw, ongoing: raw.ongoing === "on", include_in_ai: raw.include_in_ai === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;

  try {
    const session = await requireWrite(ownerId);
    const isMedication = values.category === "medication";
    const { error } = await session.supabase.from("medical_events").insert({
      ...values,
      end_date: values.ongoing ? null : values.end_date,
      dosage: isMedication ? values.dosage : null,
      frequency: isMedication ? values.frequency : null,
      owner_id: ownerId,
      created_by: session.userId,
      household_id: session.household.id,
    });
    if (error) return { error: "Couldn't save the entry." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Added to the timeline." };
}

export async function setEventIncludeInAi(eventId: string, ownerId: string, include: boolean): Promise<ActionResult> {
  const session = await requireWrite(ownerId);
  const { error } = await session.supabase.from("medical_events").update({ include_in_ai: include }).eq("id", eventId);
  if (error) return { error: "Couldn't save that. Try again." };
  refresh();
  return { ok: true };
}

export async function endMedicalEvent(eventId: string, ownerId: string): Promise<ActionResult> {
  const session = await requireWrite(ownerId);
  const today = todayIn(session.profile.timezone);
  const { error } = await session.supabase.from("medical_events").update({ ongoing: false, end_date: today }).eq("id", eventId);
  if (error) return { error: "Couldn't save that. Try again." };
  refresh();
  return { ok: true };
}

/** Edits any timeline entry, including ones read from papers. */
export async function updateMedicalEvent(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(form);
  const id = z.uuid().safeParse(raw.id);
  if (!id.success) return { error: "Entry not found." };
  const parsed = eventSchema.safeParse({ ...raw, ongoing: raw.ongoing === "on", include_in_ai: raw.include_in_ai === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(ownerId);
    const isMedication = values.category === "medication";
    const { data, error } = await session.supabase
      .from("medical_events")
      .update({
        ...values,
        related_event_id: values.related_event_id === id.data ? null : values.related_event_id,
        end_date: values.ongoing ? null : values.end_date,
        dosage: isMedication ? values.dosage : null,
        frequency: isMedication ? values.frequency : null,
        severity: isMedication ? null : values.severity,
      })
      .eq("id", id.data)
      .eq("owner_id", ownerId)
      .select("id");
    if (error || !data?.length) return { error: "Couldn't save the changes." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

/** Deletes a timeline entry: the person it belongs to, or whoever added it (e.g. imported the papers). */
export async function deleteMedicalEvent(eventId: string, ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite(ownerId);
    const { data, error } = await session.supabase.from("medical_events").delete().eq("id", eventId).eq("owner_id", ownerId).select("id");
    if (error || !data?.length) return { error: "Only the person it belongs to, or whoever added it, can delete this." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Deleted." };
}

// --------------------------------------------------------------- profile ----

const profileSchema = z.object({
  ownerId: z.uuid(),
  date_of_birth: optionalDate,
  sex: z.enum(["female", "male", "other"]).or(z.literal("")).transform((v) => (v === "" ? null : v)),
  blood_group: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
    .or(z.literal(""))
    .transform((v) => (v === "" ? null : v)),
  height_cm: z
    .string()
    .transform((v) => (v.trim() === "" ? null : Number(v)))
    .refine((v) => v === null || (v >= 30 && v <= 260), "Height must be between 30 and 260 cm"),
  notes: optionalText(4000),
  include_in_ai: z.boolean(),
});

export async function saveMedicalProfile(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(form);
  const parsed = profileSchema.safeParse({ ...raw, include_in_ai: raw.include_in_ai === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(ownerId);
    const { data: existing } = await session.supabase
      .from("medical_profiles")
      .select("owner_id")
      .eq("owner_id", ownerId)
      .maybeSingle();
    const { error } = existing
      ? await session.supabase.from("medical_profiles").update(values).eq("owner_id", ownerId)
      : ownerId === session.userId
        ? await session.supabase.from("medical_profiles").insert({ ...values, owner_id: ownerId })
        : { error: { message: "Only they can create their profile" } };
    if (error) return { error: error.message === "Only they can create their profile" ? error.message : "Couldn't save." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

// ------------------------------------------------------------- documents ----

const documentSchema = z.object({
  ownerId: z.uuid(),
  title: z.string().trim().min(1, "Add a title").max(200),
  doc_type: z.enum(DOC_TYPES),
  document_date: optionalDate,
  provider: optionalText(200),
  notes: optionalText(4000),
  storage_path: z.string().min(1).max(300),
  mime_type: z.string().min(1).max(100),
  size_bytes: z.number().int().positive().max(20 * 1024 * 1024),
  include_in_ai: z.boolean(),
});

/** Called after the browser uploaded the file to Storage. */
export async function createMedicalDocument(input: z.input<typeof documentSchema>): Promise<ActionResult & { id?: string }> {
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;
  if (!values.storage_path.startsWith(`${ownerId}/`)) return { error: "Invalid upload path" };
  try {
    const session = await requireWrite(ownerId);
    const { data, error } = await session.supabase
      .from("medical_documents")
      .insert({ ...values, owner_id: ownerId, created_by: session.userId, household_id: session.household.id })
      .select("id")
      .single();
    if (error || !data) return { error: "Couldn't save the document." };
    refresh();
    return { ok: true, id: data.id };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function setDocumentIncludeInAi(documentId: string, ownerId: string, include: boolean): Promise<ActionResult> {
  const session = await requireWrite(ownerId);
  const { error } = await session.supabase.from("medical_documents").update({ include_in_ai: include }).eq("id", documentId);
  if (error) return { error: "Couldn't save that. Try again." };
  refresh();
  return { ok: true };
}

export async function deleteMedicalDocument(documentId: string): Promise<ActionResult> {
  const session = await getSession();
  const { data } = await session.supabase
    .from("medical_documents")
    .select("storage_path, owner_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!data || data.owner_id !== session.userId) return { error: "Only the person who uploaded it can delete it." };
  await session.supabase.storage.from("medical-documents").remove([data.storage_path]);
  const { data: rows, error } = await session.supabase.from("medical_documents").delete().eq("id", documentId).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refresh();
  return { ok: true };
}

/** Saves the AI-proposed timeline entries and lab values the user ticked. */
export async function importExtractedEvents(documentId: string, events: unknown, labs: unknown = []): Promise<ActionResult> {
  const parsed = z.array(extractedEventSchema).max(100).safeParse(events);
  const parsedLabs = z.array(labResultSchema).max(200).safeParse(labs);
  if (!parsed.success || !parsedLabs.success) return { error: "Some entries are invalid. Check dates (YYYY-MM-DD)." };
  if (parsed.data.length === 0 && parsedLabs.data.length === 0) return { error: "Select at least one entry." };

  const session = await getSession();
  const { data: doc } = await session.supabase
    .from("medical_documents")
    .select("owner_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!doc) return { error: "Document not found." };
  if (session.accessTo(MODULE, doc.owner_id) !== "write") return { error: "You can't edit these records." };

  const rows = parsed.data.map((e) => ({
    ...e,
    end_date: e.ongoing ? null : e.end_date && e.end_date < e.start_date ? null : e.end_date,
    owner_id: doc.owner_id,
    created_by: session.userId,
    household_id: session.household.id,
    document_id: documentId,
    source: "ai_extracted" as const,
    include_in_ai: true,
  }));
  if (rows.length) {
    const { error } = await session.supabase.from("medical_events").insert(rows);
    if (error) return { error: "Couldn't add the entries." };
  }
  if (parsedLabs.data.length) {
    const { error } = await session.supabase.from("lab_results").insert(
      parsedLabs.data.map((l) => ({
        ...l,
        flag: l.flag ?? computeFlag(l.value, l.ref_low, l.ref_high),
        owner_id: doc.owner_id,
        created_by: session.userId,
        household_id: session.household.id,
        document_id: documentId,
        source: "ai_extracted" as const,
      })),
    );
    if (error) return { error: "Couldn't add the lab results." };
  }
  refresh();
  const parts = [
    rows.length ? `${rows.length} timeline ${rows.length === 1 ? "entry" : "entries"}` : null,
    parsedLabs.data.length ? `${parsedLabs.data.length} lab value${parsedLabs.data.length === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return { ok: true, message: `Added ${parts.join(" and ")}.` };
}

// ------------------------------------------------------------ lab results ----

const num = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().finite().nullable());
const labSchema = z
  .object({
    ownerId: z.uuid(),
    test_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the test date"),
    panel: optionalText(100),
    marker: z.string().trim().min(1, "Which test?").max(120),
    value: num,
    value_text: optionalText(120),
    unit: optionalText(40),
    ref_low: num,
    ref_high: num,
  })
  .refine((v) => v.value !== null || v.value_text, { message: "Enter a value" });

export async function addLabResult(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = labSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(ownerId);
    const { error } = await session.supabase.from("lab_results").insert({
      ...values,
      flag: computeFlag(values.value ?? null, values.ref_low ?? null, values.ref_high ?? null),
      owner_id: ownerId,
      created_by: session.userId,
      household_id: session.household.id,
    });
    if (error) return { error: "Couldn't save the result." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Result added." };
}

export async function setLabIncludeInAi(id: string, ownerId: string, include: boolean): Promise<ActionResult> {
  const session = await requireWrite(ownerId);
  const { error } = await session.supabase.from("lab_results").update({ include_in_ai: include }).eq("id", id);
  if (error) return { error: "Couldn't save that. Try again." };
  refresh();
  return { ok: true };
}

/** Fixes a lab value (e.g. one AI misread), re-checking it against the reference range. */
export async function updateLabResult(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(form);
  const id = z.uuid().safeParse(raw.id);
  if (!id.success) return { error: "Result not found." };
  const parsed = labSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(ownerId);
    const { data, error } = await session.supabase
      .from("lab_results")
      .update({ ...values, flag: computeFlag(values.value ?? null, values.ref_low ?? null, values.ref_high ?? null) })
      .eq("id", id.data)
      .eq("owner_id", ownerId)
      .select("id");
    if (error || !data?.length) return { error: "Couldn't save the changes." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteLabResult(id: string, ownerId: string): Promise<ActionResult> {
  try {
    const session = await requireWrite(ownerId);
    const { data, error } = await session.supabase.from("lab_results").delete().eq("id", id).eq("owner_id", ownerId).select("id");
    if (error || !data?.length) return { error: "Only the person it belongs to, or whoever added it, can delete this." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Deleted." };
}

/** Fix a paper's title, type, date, provider or notes. */
export async function updateMedicalDocument(documentId: string, ownerId: string, input: Record<string, unknown>): Promise<ActionResult> {
  const parsed = documentSchema.pick({ title: true, doc_type: true, document_date: true, provider: true, notes: true }).safeParse(Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? "" : String(v)])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const session = await requireWrite(ownerId);
    const { data, error } = await session.supabase.from("medical_documents").update(parsed.data).eq("id", documentId).eq("owner_id", ownerId).select("id");
    if (error || !data?.length) return { error: "Couldn't save the changes." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  refresh();
  return { ok: true, message: "Saved." };
}

// -------------------------------------------------------- planned tests ----
const plannedSchema = z.object({
  id: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable()),
  ownerId: z.uuid(),
  title: z.string().trim().min(1, "What's the test? e.g. HbA1c, thyroid, lipid profile").max(200),
  kind: z.enum(TEST_KINDS),
  due_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  due_time: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()),
  place: z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), z.string().trim().max(200).nullable()),
  fasting: z.boolean(),
  repeat_months: z.preprocess((v) => (v === "" || v === "0" ? null : v), z.coerce.number().int().min(1).max(60).nullable()),
  notes: z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), z.string().trim().max(1000).nullable()),
});

/** Add or change a planned test (blood work, scan, check-up). */
export async function savePlannedTest(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = plannedSchema.safeParse({ ...Object.fromEntries(form), fasting: form.get("fasting") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ownerId, ...values } = parsed.data;
  try {
    const session = await requireWrite(ownerId);
    const { error } = id
      ? await session.supabase.from("planned_tests").update(values).eq("id", id).eq("owner_id", ownerId)
      : await session.supabase.from("planned_tests").insert({ ...values, owner_id: ownerId, created_by: session.userId, household_id: session.household.id });
    if (error) return { error: error.code === "42P01" ? "Run the latest database update in Supabase first." : "Couldn't save the test." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refresh();
  return { ok: true, message: id ? "Saved." : "Test planned. You'll get reminders before it." };
}

/** Done: a repeating test moves to its next date (from today); a one-off is cleared. */
export async function markPlannedTestDone(id: string, ownerId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { error: "Not found." };
  try {
    const session = await requireWrite(ownerId);
    const today = todayIn(session.profile.timezone);
    const { data: t } = await session.supabase.from("planned_tests").select("repeat_months").eq("id", id).eq("owner_id", ownerId).maybeSingle();
    if (!t) return { error: "Not found." };
    const next = nextAfterDone(t as { repeat_months: number | null }, today);
    const { error } = next
      ? await session.supabase.from("planned_tests").update({ due_on: next, last_done_on: today }).eq("id", id)
      : await session.supabase.from("planned_tests").delete().eq("id", id);
    if (error) return { error: "Couldn't update the test." };
    refresh();
    return { ok: true, message: next ? `Done. Next one planned for ${next}.` : "Done. Add the results when you get them." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
}

export async function deletePlannedTest(id: string, ownerId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { error: "Not found." };
  try {
    const session = await requireWrite(ownerId);
    const { error } = await session.supabase.from("planned_tests").delete().eq("id", id).eq("owner_id", ownerId);
    if (error) return { error: "Couldn't remove the test." };
  } catch (e) {
    return { error: errorMessage(e) };
  }
  refresh();
  return { ok: true, message: "Removed." };
}
