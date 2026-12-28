"use server";

import { saved } from "@/lib/saved";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LOOK_ACCOUNT_COOKIE, isLook } from "@/lib/looks";
import { cleanTierModels } from "@/lib/ai/tiers";
import { getSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto";
import { generate } from "@/lib/ai/gemini";
import { GoogleGenAI } from "@google/genai";
import { MODELS, classifyAiError, cleanGeminiKey, isPlausibleGeminiKey } from "@/lib/ai/retry";
import { MODULES, MODULE_BY_KEY, SHARE_ONLY } from "@/modules/registry";
import { PACKS, hiddenFor, type PackKey } from "@/modules/packs";
import { cookies } from "next/headers";
import { LANGS, LANG_COOKIE } from "@/lib/i18n/core";
import type { ActionResult } from "@/lib/types";

function refreshAll() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- profile ----

const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Name is required").max(60),
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone"),
  units: z.enum(["metric", "imperial"]),
  language: z.enum(LANGS),
  home_view: z.enum(["arc", "bars", "tiles"]),
  ai_use_medical_history: z.boolean(),
});

export async function saveProfile(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(form);
  const parsed = profileSchema.safeParse({ ...raw, ai_use_medical_history: raw.ai_use_medical_history === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const session = await getSession();
  const { error } = await session.supabase.from("profiles").update(parsed.data).eq("id", session.userId);
  if (error) return { error: "Couldn't save." };
  // Remembered on this device too, so sign-in pages use the same language.
  (await cookies()).set(LANG_COOKIE, parsed.data.language, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  refreshAll();
  return { ok: true, message: "Saved." };
}

/** Your look on every device (a device's own choice still wins there). */
export async function saveLook(look: string): Promise<ActionResult> {
  if (!isLook(look)) return { error: "Pick one of the looks." };
  const session = await getSession();
  const { error } = await session.supabase.from("profiles").update({ look }).eq("id", session.userId);
  if (error) return { error: "Couldn't save." };
  (await cookies()).set(LOOK_ACCOUNT_COOKIE, look, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  return { ok: true };
}

// -------------------------------------------------------------- household ----

export async function renameHousehold(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const name = z.string().trim().min(1).max(80).safeParse(form.get("name"));
  if (!name.success) return { error: "Enter a name (max 80 characters)." };
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can rename it." };
  const { error } = await session.supabase.from("households").update({ name: name.data }).eq("id", session.household.id);
  if (error) return { error: "Couldn't rename the household." };
  refreshAll();
  return { ok: true, message: "Renamed." };
}

/** "Just me for now": hide the prompts to invite a partner (an invite still works any time). */
export async function setSolo(solo: boolean): Promise<ActionResult> {
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can change this." };
  const { error } = await session.supabase.from("households").update({ solo }).eq("id", session.household.id);
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  refreshAll();
  return { ok: true, message: solo ? "Got it: just you for now. You can invite someone any time." : "Partner prompts are back." };
}

export async function createInvite(): Promise<ActionResult & { code?: string }> {
  const session = await getSession();
  const { data, error } = await session.supabase.rpc("create_invite", { hid: session.household.id });
  if (error) return { error: "Couldn't create an invite." };
  revalidatePath("/settings/household");
  return { ok: true, code: data as string };
}

export async function revokeInvite(inviteId: string): Promise<ActionResult> {
  const session = await getSession();
  const { data: rows, error } = await session.supabase.from("invites").delete().eq("id", inviteId).eq("household_id", session.household.id).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  revalidatePath("/settings/household");
  return { ok: true };
}

export async function removeMember(userId: string): Promise<ActionResult> {
  const session = await getSession();
  if (session.me.role !== "owner" || userId === session.userId) return { error: "Only the household owner can remove members." };
  // Revoke shares in both directions before removing.
  const { error: error1 } = await session.supabase.from("module_shares").delete().eq("owner_id", session.userId).eq("grantee_id", userId);
  if (error1) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  const { error: error2 } = await session.supabase.from("household_members").delete().eq("household_id", session.household.id).eq("user_id", userId);
  if (error2) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  refreshAll();
  return { ok: true };
}

export async function leaveHousehold() {
  const session = await getSession();
  await session.supabase.rpc("leave_household", { hid: session.household.id });
  refreshAll();
  redirect("/onboarding");
}

export async function setModuleEnabled(moduleKey: string, enabled: boolean) {
  const def = MODULE_BY_KEY[moduleKey];
  if (!def || def.status !== "available") return;
  const session = await getSession();
  saved(await session.supabase
    .from("household_modules")
    .upsert({ household_id: session.household.id, module_key: moduleKey, enabled }, { onConflict: "household_id,module_key" }));
  refreshAll();
}

/** Switch a feature off (or back on) just for me: it leaves my menus, hubs and Today. */
export async function setModuleHiddenForMe(moduleKey: string, hidden: boolean): Promise<ActionResult> {
  const def = MODULE_BY_KEY[moduleKey];
  if (!def || def.status !== "available") return { error: "Unknown feature." };
  const session = await getSession();
  const { data, error: readError } = await session.supabase.from("profiles").select("hidden_modules").eq("id", session.userId).single();
  if (readError) return { error: "Run the latest database update in Supabase to switch features per person." };
  const cur = new Set<string>((data?.hidden_modules as string[] | null) ?? []);
  if (hidden) cur.add(moduleKey);
  else cur.delete(moduleKey);
  const { error } = await session.supabase.from("profiles").update({ hidden_modules: [...cur] }).eq("id", session.userId);
  if (error) return { error: "Couldn't save." };
  refreshAll();
  return { ok: true, message: hidden ? `${def.name} is off for you.` : `${def.name} is on for you.` };
}

/** Apply starter packs: show their features (and the basics), hide the rest, for me only. */
export async function applyPacks(packs: string[]): Promise<ActionResult> {
  const keys = packs.filter((k): k is PackKey => PACKS.some((p) => p.key === k));
  if (!keys.length) return { error: "Pick at least one." };
  const session = await getSession();
  const available = MODULES.filter((m) => m.href && m.status === "available" && session.isModuleEnabled(m.key)).map((m) => m.key);
  const { error } = await session.supabase.from("profiles").update({ hidden_modules: hiddenFor(keys, available) }).eq("id", session.userId);
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  refreshAll();
  const shown = available.length - hiddenFor(keys, available).length;
  return { ok: true, message: `${shown} features on for you. The rest are hidden, not deleted.` };
}

// --------------------------------------------------------------------- AI ----

export async function saveAiModel(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const model = z.enum(["standard", "best"]).safeParse(form.get("ai_model"));
  if (!model.success) return { error: "Pick a model." };
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can change this." };
  const { error } = await session.supabase.from("households").update({ ai_model: model.data }).eq("id", session.household.id);
  if (error) return { error: "Couldn't save. If you set up Daybeat before November 2026, run update-existing-database.sql in Supabase first." };
  refreshAll();
  return { ok: true, message: "Saved." };
}

/** Sends one tiny request through the same path as every AI feature and reports what happened. */
export async function testAi(): Promise<ActionResult> {
  const session = await getSession();
  const started = Date.now();
  try {
    const res = await generate(session, { contents: "Reply with the single word OK.", config: { temperature: 0, maxOutputTokens: 16 } }, { feature: "ai_test" });
    return { ok: true, message: `Working: ${res.modelUsed} answered in ${((Date.now() - started) / 1000).toFixed(1)} s.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The AI test failed." };
  }
}

export async function saveAiLimit(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const limit = z.coerce.number().int().min(0).max(1000).safeParse(form.get("ai_daily_limit"));
  if (!limit.success) return { error: "Enter a number between 0 and 1000." };
  const optional = (max: number, min = 0) => z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(min).max(max).nullable());
  const budget = optional(1_000_000, 10).safeParse(form.get("ai_monthly_budget_inr"));
  const searches = optional(500).safeParse(form.get("ai_search_daily_limit"));
  if (!budget.success) return { error: "The monthly budget should be at least ₹10, or blank." };
  if (!searches.success) return { error: "Web searches a day: a number up to 500, or blank." };
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can change this." };
  const { error } = await session.supabase.from("households").update({ ai_daily_limit: limit.data, ai_monthly_budget_inr: budget.data, ai_search_daily_limit: searches.data }).eq("id", session.household.id);
  if (error) {
    await session.supabase.from("households").update({ ai_daily_limit: limit.data }).eq("id", session.household.id);
    return { error: "Saved the daily limit. The budget needs the latest database update in Supabase." };
  }
  refreshAll();
  return { ok: true, message: "Saved." };
}

/** Stores the household's own Gemini key, encrypted. Owner only. */
export async function saveGeminiKey(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const key = z
    .string()
    .refine(isPlausibleGeminiKey, "That doesn't look like a Gemini API key. Copy the whole key from aistudio.google.com/apikey (it starts with AQ. or AIza).")
    .safeParse(cleanGeminiKey(form.get("gemini_key")));
  if (!key.success) return { error: key.error.issues[0].message };
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can change the AI key." };

  // Ask Google before saving, so a bad key is caught here and not on the next scan.
  try {
    await new GoogleGenAI({ apiKey: key.data }).models.generateContent({
      model: MODELS.standard,
      contents: "Reply with OK.",
      config: { maxOutputTokens: 5, abortSignal: AbortSignal.timeout(15_000) },
    });
  } catch (e) {
    const kind = classifyAiError(e).kind;
    if (kind === "key") {
      const detail = String((e as Error)?.message ?? "").replace(/\s+/g, " ").slice(0, 200);
      return { error: `Google didn't accept this key${detail ? `: ${detail}` : "."}` };
    }
    // Quota, busy or timeout: the key itself may be fine, so save it.
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.from("household_secrets").upsert({
      household_id: session.household.id,
      gemini_key_ciphertext: encryptSecret(key.data),
      gemini_key_last4: key.data.slice(-4),
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    await admin.from("households").update({ has_custom_ai_key: true }).eq("id", session.household.id);
  } catch (e) {
    console.error("save gemini key failed", e);
    return { error: "Couldn't store the key. Check the server's encryption settings." };
  }
  refreshAll();
  return { ok: true, message: "Key saved. Your household now uses its own Gemini key." };
}

export async function removeGeminiKey(): Promise<ActionResult> {
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can remove the key." };
  const admin = createAdminClient();
  const { error: error1 } = await admin.from("household_secrets").delete().eq("household_id", session.household.id);
  if (error1) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  const { error: error2 } = await admin.from("households").update({ has_custom_ai_key: false }).eq("id", session.household.id);
  if (error2) return { error: "Couldn't save that. Try again." };
  refreshAll();
  return { ok: true };
}

// ---------------------------------------------------------------- sharing ----

export async function setShare(granteeId: string, moduleKey: string, level: "none" | "read" | "write") {
  const def = MODULE_BY_KEY[moduleKey] ?? SHARE_ONLY.find((m) => m.key === moduleKey);
  if (!def || ("scope" in def && def.scope === "household")) return;
  const session = await getSession();
  if (!session.members.some((m) => m.user_id === granteeId) || granteeId === session.userId) return;

  if (level === "none") {
    saved(await session.supabase
      .from("module_shares")
      .delete()
      .eq("owner_id", session.userId)
      .eq("grantee_id", granteeId)
      .eq("module_key", moduleKey));
  } else {
    saved(await session.supabase
      .from("module_shares")
      .upsert(
        { owner_id: session.userId, grantee_id: granteeId, module_key: moduleKey, level },
        { onConflict: "owner_id,grantee_id,module_key" },
      ));
  }
  refreshAll();
}

export async function switchHousehold(hid: string) {
  const session = await getSession();
  const { error } = await session.supabase.rpc("switch_household", { hid });
  if (!error) {
    refreshAll();
    redirect("/");
  }
}

/** My clock times for supplement timings (morning, with a meal…); blank = the default. */
export async function saveSupplementTimes(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const keys = ["morning", "with_meal", "afternoon", "post_workout", "evening", "bedtime"];
  const times: Record<string, string> = {};
  for (const k of keys) {
    const v = String(form.get(k) ?? "").trim();
    if (!v) continue;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { error: "Use times like 07:30." };
    times[k] = v;
  }
  const session = await getSession();
  const { error } = await session.supabase.from("profiles").update({ supplement_times: times }).eq("id", session.userId);
  if (error) return { error: "Couldn't save. If you've just updated the app, run the latest database update in Supabase." };
  refreshAll();
  return { ok: true, message: "Times saved." };
}

/** The Gemini model per AI tier, for a household on its own key (owner only). */
export async function saveTierModels(input: unknown): Promise<ActionResult> {
  const session = await getSession();
  if (session.me.role !== "owner") return { error: "Only the household owner can change AI models." };
  const models = cleanTierModels(input);
  const { error } = await session.supabase.from("households").update({ ai_models: models }).eq("id", session.household.id);
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  refreshAll();
  return { ok: true, message: session.household.has_custom_ai_key ? "Saved: these models now run on your key." : "Saved. They take effect when you add your own Gemini key." };
}
