"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser, pushConfigured } from "@/lib/push";
import type { ActionResult } from "@/lib/types";
import { addDays, todayIn } from "@/lib/dates";

const subSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});

export async function savePushSubscription(sub: unknown, userAgent: string): Promise<ActionResult> {
  const parsed = subSchema.safeParse(sub);
  if (!parsed.success) return { error: "Invalid subscription" };
  const session = await getSession();
  // The endpoint is unique per device; re-subscribing moves it to this user.
  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await session.supabase.from("push_subscriptions").insert({
    user_id: session.userId,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: userAgent.slice(0, 300),
  });
  if (error) return { error: "Couldn't save this device." };
  revalidatePath("/settings/notifications");
  return { ok: true, message: "Notifications are on for this device." };
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", session.userId);
  if (error) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  revalidatePath("/settings/notifications");
  return { ok: true };
}

export async function removeDevice(id: string): Promise<ActionResult> {
  const session = await getSession();
  const { data: rows, error } = await session.supabase.from("push_subscriptions").delete().eq("id", id).eq("user_id", session.userId).select("id");
  if (error || !rows?.length) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  revalidatePath("/settings/notifications");
  return { ok: true };
}

export async function sendTestNotification(): Promise<ActionResult> {
  if (!pushConfigured()) return { error: "Push isn't configured on the server (VAPID keys missing)." };
  const session = await getSession();
  const res = await notifyUser(createAdminClient(), session.userId, {
    kind: "test",
    refKey: `test:${Date.now()}`,
    title: "Daybeat notifications work 🎉",
    body: "You'll get reminders here.",
    url: "/settings/notifications",
  });
  return res === "sent" ? { ok: true, message: "Sent. It should appear in a few seconds." } : { error: res === "no-devices" ? "Turn on notifications for this device first." : "Couldn't send." };
}

const time = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^\d{2}:\d{2}$/).nullable());
const prefsSchema = z.object({
  medicines: z.boolean(),
  fitness: z.boolean(),
  expiries: z.boolean(),
  renewals: z.boolean(),
  maintenance: z.boolean(),
  child: z.boolean(),
  digest: z.boolean(),
  digest_ai: z.boolean(),
  occasions: z.boolean(),
  travel: z.boolean(),
  water: z.boolean(),
  planner: z.boolean(),
  body_habits: z.boolean(),
  body_day: z.boolean(),
  news: z.boolean(),
  emails: z.boolean(),
  close_day_smart: z.boolean(),
  close_day: z.boolean(),
  close_day_time: z.string().regex(/^\d{2}:\d{2}$/),
  partner_updates: z.boolean(),
  dose_alert_family: z.boolean(),
  dose_alert_after: z.coerce.number().int().min(15).max(240).default(60),
  water_target_ml: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(500).max(6000).nullable()),
  water_interval_min: z.coerce.number().int().min(30).max(360),
  water_start: z.string().regex(/^\d{2}:\d{2}$/),
  water_end: z.string().regex(/^\d{2}:\d{2}$/),
  daily_hour: z.coerce.number().int().min(0).max(23),
  quiet_start: time,
  quiet_end: time,
});

export async function saveNotificationPrefs(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const flags = ["medicines", "fitness", "expiries", "renewals", "maintenance", "child", "digest", "digest_ai", "occasions", "travel", "water", "planner", "body_habits", "body_day", "news", "emails", "close_day_smart", "close_day", "partner_updates", "dose_alert_family"];
  const parsed = prefsSchema.safeParse({
    ...Object.fromEntries(form),
    ...Object.fromEntries(flags.map((f) => [f, form.get(f) === "on"])),
  });
  if (!parsed.success) return { error: "Check the times and water settings." };
  if (parsed.data.water_start >= parsed.data.water_end) return { error: "Water reminders must start before they end." };
  const session = await getSession();
  let { error } = await session.supabase.from("notification_prefs").upsert({ ...parsed.data, user_id: session.userId }, { onConflict: "user_id" });
  if (error) {
    // Older database without the AI-summary column: save the rest.
    const { digest_ai: _skip, body_habits: _skip2, body_day: _skip8, news: _skip3, emails: _skip4, close_day_smart: _skip5, dose_alert_family: _skip6, dose_alert_after: _skip7, ...rest } = parsed.data;
    void _skip6;
    void _skip7;
    void _skip5;
    void _skip4;
    void _skip;
    void _skip2;
    void _skip8;
    void _skip3;
    ({ error } = await session.supabase.from("notification_prefs").upsert({ ...rest, user_id: session.userId }, { onConflict: "user_id" }));
  }
  if (error) return { error: "Couldn't save." };
  revalidatePath("/settings/notifications");
  return { ok: true, message: "Saved." };
}

/** Just the daily water target (My targets); the other reminder settings stay as they are. */
export async function setWaterTarget(ml: number): Promise<ActionResult> {
  const v = z.number().int().min(500).max(6000).safeParse(Math.round(ml / 50) * 50);
  if (!v.success) return { error: "Pick between 500 and 6,000 ml." };
  const session = await getSession();
  const { error } = await session.supabase.from("notification_prefs").upsert({ user_id: session.userId, water_target_ml: v.data }, { onConflict: "user_id" });
  if (error) return { error: "Couldn't save." };
  revalidatePath("/", "layout");
  return { ok: true, message: `Water target: ${(v.data / 1000).toLocaleString("en-IN")} L a day.` };
}

/**
 * Carer hand-over: my medicine alarms also ring on this family member's Android phone until `until`. They must be
 * in my household and have write access to my Medicines (so Taken logs it for me). `to` null stops it.
 */
export async function setAlarmHandover(to: string | null, until: string | null): Promise<ActionResult> {
  const session = await getSession();
  const today = todayIn(session.profile.timezone);
  if (to) {
    if (!z.uuid().safeParse(to).success || !until || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { error: "Pick who and until when." };
    if (until < today) return { error: "Pick today or a later date." };
    if (until > addDays(today, 60)) return { error: "Up to 60 days at a time." };
    const { data: share } = await session.supabase.from("module_shares").select("level").eq("owner_id", session.userId).eq("grantee_id", to).eq("module_key", "medicines").maybeSingle();
    if (share?.level !== "write" || !session.members.some((m) => m.user_id === to)) return { error: "They need edit access to your Medicines first (Settings → Sharing)." };
  }
  const { error } = await session.supabase.from("notification_prefs").upsert({ user_id: session.userId, alarm_handover_to: to, alarm_handover_until: to ? until : null }, { onConflict: "user_id" });
  if (error) return { error: "Run the latest database update in Supabase first." };
  revalidatePath("/settings/notifications");
  const who = session.members.find((m) => m.user_id === to)?.display_name;
  return { ok: true, message: to ? `Your medicine alarms will also ring on ${who}'s phone until ${until}.` : "Hand-over stopped." };
}
