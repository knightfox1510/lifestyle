"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cleanTierModels } from "@/lib/ai/tiers";
import { runFoodLab, type LabRow } from "@/lib/ai/food-lab";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/push";
import type { ActionResult } from "@/lib/types";

const schema = z.object({
  title: z.string().trim().min(1, "Give it a title").max(80),
  body: z.string().trim().max(300).optional().transform((v) => v || null),
  url: z.string().trim().regex(/^\/[A-Za-z0-9/_?=&#.-]*$/, "A link inside the app, like /routines").optional().or(z.literal("")).transform((v) => v || null),
  push: z.boolean(),
});

/** Post an announcement: a banner for everyone, and (if asked) a push to everyone who allows news. */
export async function postAnnouncement(input: unknown): Promise<ActionResult & { sent?: number }> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = createAdminClient();
  const { title, body, url, push } = parsed.data;
  const { data, error } = await db.from("announcements").insert({ title, body, url, pushed: push }).select("id").single();
  if (error || !data) return { error: "Couldn't post it. Run the latest database update in Supabase if this keeps happening." };
  let sent = 0;
  if (push) {
    const [{ data: subs }, { data: off }] = await Promise.all([
      db.from("push_subscriptions").select("user_id"),
      db.from("notification_prefs").select("user_id").eq("news", false),
    ]);
    const skip = new Set(((off ?? []) as { user_id: string }[]).map((r) => r.user_id));
    const ids = [...new Set(((subs ?? []) as { user_id: string }[]).map((r) => r.user_id))].filter((id) => !skip.has(id));
    for (let i = 0; i < ids.length; i += 20) {
      const out = await Promise.allSettled(ids.slice(i, i + 20).map((id) => notifyUser(db, id, { kind: "news", refKey: `news:${data.id}`, title: `📣 ${title}`, body: body ?? "", url: url ?? "/" })));
      sent += out.filter((o) => o.status === "fulfilled" && o.value === "sent").length;
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, message: push ? `Posted, and sent to ${sent} ${sent === 1 ? "person" : "people"}.` : "Posted as a banner.", sent };
}

/** App-wide: AI for everyone, or only for Plus households (and households with their own key). */
export async function setAiAccess(mode: "everyone" | "plus"): Promise<ActionResult> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  if (mode !== "everyone" && mode !== "plus") return { error: "Pick everyone or Plus." };
  const { error } = await createAdminClient().from("app_settings").upsert({ key: "ai_access", value: mode, updated_at: new Date().toISOString() });
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  revalidatePath("/admin");
  return { ok: true, message: mode === "plus" ? "AI is now for Plus households only." : "AI is now on for everyone." };
}

/** Give a household Plus for some days (0 ends it now). */
export async function grantPlus(householdId: string, days: number): Promise<ActionResult> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  if (!z.uuid().safeParse(householdId).success || !Number.isInteger(days) || days < 0 || days > 3660) return { error: "Pick a household and a number of days." };
  const until = days === 0 ? new Date().toISOString() : new Date(Date.now() + days * 86_400_000).toISOString();
  const { error } = await createAdminClient().from("households").update({ plus_until: until, plus_source: "admin" }).eq("id", householdId);
  if (error) return { error: "Couldn't save it." };
  revalidatePath("/admin");
  return { ok: true, message: days === 0 ? "Plus ended." : `Plus on for ${days} days.` };
}

/** Days of free Plus for each new household (0 = no trial). */
export async function setTrialDays(days: number): Promise<ActionResult> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  if (!Number.isInteger(days) || days < 0 || days > 90) return { error: "Between 0 and 90 days." };
  const { error } = await createAdminClient().from("app_settings").upsert({ key: "trial_days", value: days, updated_at: new Date().toISOString() });
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  revalidatePath("/admin");
  return { ok: true, message: days ? `New households get ${days} days of Plus.` : "No trial for new households." };
}

/** Default models per tier for everyone on the app's key (Plus and free). */
export async function setAppTierModels(input: unknown): Promise<ActionResult> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  const { error } = await createAdminClient().from("app_settings").upsert({ key: "ai_models", value: cleanTierModels(input), updated_at: new Date().toISOString() });
  if (error) return { error: "Couldn't save. Run the latest database update in Supabase if this keeps happening." };
  revalidatePath("/admin/ai");
  return { ok: true, message: "Saved. It applies within a minute." };
}

/** Runs the meal-logging accuracy and cost lab on the app's key, and keeps the result. */
export async function runFoodLabAction(input: unknown): Promise<ActionResult & { rows?: LabRow[] }> {
  const session = await getSession();
  if (!isAdmin(session.email)) return { error: "Only admins can do that." };
  const parsed = z.array(z.object({ model: z.enum(["lite", "flash", "pro"]), thinking: z.enum(["minimal", "low"]) })).min(1).max(5).safeParse(input);
  if (!parsed.success) return { error: "Pick at least one model." };
  try {
    const rows = await runFoodLab(parsed.data);
    await createAdminClient().from("app_settings").upsert({ key: "ai_lab", value: { at: new Date().toISOString(), rows }, updated_at: new Date().toISOString() });
    revalidatePath("/admin/ai");
    return { ok: true, message: "Done.", rows };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
