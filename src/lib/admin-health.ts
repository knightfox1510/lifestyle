import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { latestRelease } from "@/lib/app-release";
import { adminUserIds } from "@/lib/admin";

export type Check = { group: string; label: string; status: "ok" | "warn" | "fail"; detail: string; fix?: string };

const has = (k: string) => Boolean(process.env[k]?.trim());
const timeout = (ms: number) => AbortSignal.timeout(ms);

/** Env settings: present or not (values are never shown). */
const ENV: { key: string; label: string; need: "fail" | "warn"; why: string }[] = [
  { key: "NEXT_PUBLIC_SUPABASE_URL", label: "Supabase address", need: "fail", why: "the app can't reach its database" },
  { key: "SUPABASE_SERVICE_ROLE_KEY", label: "Supabase service key", need: "fail", why: "reminders, admin, payments and emails can't run" },
  { key: "APP_ENCRYPTION_KEY", label: "Encryption key", need: "fail", why: "households can't save their own Gemini key" },
  { key: "ADMIN_EMAILS", label: "Admin emails", need: "fail", why: "nobody can open this page" },
  { key: "CRON_SECRET", label: "Reminder job secret", need: "fail", why: "the reminder job is refused" },
  { key: "GEMINI_API_KEY", label: "Gemini key (yours)", need: "warn", why: "AI only works for households with their own key" },
  { key: "NEXT_PUBLIC_VAPID_PUBLIC_KEY", label: "Push key (public)", need: "fail", why: "no notifications" },
  { key: "VAPID_PRIVATE_KEY", label: "Push key (private)", need: "fail", why: "no notifications" },
  { key: "NEXT_PUBLIC_SITE_URL", label: "Site address", need: "warn", why: "links in emails and referral links use the default vercel.app address" },
  { key: "NEXT_PUBLIC_CONTACT_EMAIL", label: "Contact email", need: "fail", why: "privacy, contact and refund pages have no email (Razorpay and the DPDP Act need one)" },
  { key: "NEXT_PUBLIC_LEGAL_NAME", label: "Registered business name", need: "warn", why: "the contact page shows ChillarFlow instead of the registered name" },
  { key: "NEXT_PUBLIC_BUSINESS_ADDRESS", label: "Business address", need: "warn", why: "Razorpay's website review looks for an address" },
  { key: "NEXT_PUBLIC_CONTACT_PHONE", label: "Contact phone", need: "warn", why: "Razorpay's website review looks for a phone number" },
  { key: "NEXT_PUBLIC_GRIEVANCE_OFFICER", label: "Grievance officer", need: "warn", why: "the DPDP Act expects a named grievance officer" },
  { key: "RAZORPAY_KEY_ID", label: "Razorpay key id", need: "warn", why: "no subscriptions" },
  { key: "RAZORPAY_KEY_SECRET", label: "Razorpay key secret", need: "warn", why: "no subscriptions" },
  { key: "RAZORPAY_PLAN_ID", label: "Razorpay monthly plan", need: "warn", why: "no subscriptions" },
  { key: "RAZORPAY_WEBHOOK_SECRET", label: "Razorpay webhook secret", need: "warn", why: "renewals and cancellations aren't recorded" },
  { key: "RESEND_API_KEY", label: "Resend key", need: "warn", why: "no welcome, nudge or recap emails" },
  { key: "EMAIL_FROM", label: "Email sender", need: "warn", why: "no welcome, nudge or recap emails" },
];

/** One probe per database update: a column or table it added. */
const SCHEMA: { label: string; table: string; column: string }[] = [
  { label: "Routines", table: "routines", column: "id" },
  { label: "Downloads bucket and admin (last seen)", table: "profiles", column: "last_seen_on" },
  { label: "Announcements", table: "announcements", column: "id" },
  { label: "Plus and app settings", table: "app_settings", column: "key" },
  { label: "Solo households and feedback", table: "households", column: "solo" },
  { label: "Referrals and trial", table: "households", column: "referral_code" },
  { label: "Email log", table: "email_log", column: "key" },
  { label: "Smart close-your-day", table: "notification_prefs", column: "close_day_smart" },
  { label: "Cycle modes", table: "cycle_settings", column: "mode" },
  { label: "Consent", table: "profiles", column: "consent_version" },
];

export async function runHealthChecks(adminUserId: string): Promise<Check[]> {
  const out: Check[] = [];
  for (const e of ENV) {
    out.push(has(e.key)
      ? { group: "Settings (Vercel)", label: e.label, status: "ok", detail: `${e.key} is set` }
      : { group: "Settings (Vercel)", label: e.label, status: e.need, detail: `${e.key} is missing: ${e.why}.`, fix: `Vercel → Settings → Environment Variables → add ${e.key}, then redeploy.` });
  }
  if (!has("SUPABASE_SERVICE_ROLE_KEY")) return out;
  const db = createAdminClient();

  // Database updates.
  const probes = await Promise.all(SCHEMA.map((s) => db.from(s.table).select(s.column).limit(1).then((r) => r.error, () => ({ message: "unreachable" }))));
  SCHEMA.forEach((s, i) => {
    const err = probes[i];
    out.push(err
      ? { group: "Database updates", label: s.label, status: "fail", detail: `Not applied: ${s.table}.${s.column} is missing${(err as { message?: string }).message ? ` (${String((err as { message?: string }).message).slice(0, 80)})` : ""}.`, fix: "Run the matching block from supabase/setup/update-existing-database.sql in the Supabase SQL Editor (it's safe to run again)." }
      : { group: "Database updates", label: s.label, status: "ok", detail: "Applied." });
  });
  const { data: bucket } = await db.storage.getBucket("downloads").then((r) => r, () => ({ data: null }));
  out.push(bucket ? { group: "Database updates", label: "Downloads bucket", status: "ok", detail: "Exists." } : { group: "Database updates", label: "Downloads bucket", status: "fail", detail: "Missing: the download page can't offer the APK.", fix: "Run the downloads block of update-existing-database.sql." });

  // Reminder job heartbeat.
  const { data: tick } = await db.from("app_settings").select("value").eq("key", "last_tick").maybeSingle();
  const at = typeof tick?.value === "string" ? Date.parse(tick.value) : NaN;
  const mins = Number.isFinite(at) ? Math.round((Date.now() - at) / 60000) : null;
  out.push(mins === null
    ? { group: "Reminders", label: "Reminder job", status: "fail", detail: "Hasn't run since this check was added.", fix: "Set up the 5-minute job in Supabase (pg_cron + pg_net calling /api/cron/tick with the CRON_SECRET), as in the setup guide. The daily Vercel cron alone only covers 09:00." }
    : mins <= 15 ? { group: "Reminders", label: "Reminder job", status: "ok", detail: `Last ran ${mins} min ago.` }
    : mins <= 26 * 60 ? { group: "Reminders", label: "Reminder job", status: "warn", detail: `Last ran ${Math.round(mins / 60)} h ago: only the daily run is reaching the app, so timed reminders are late or missing.`, fix: "Check the 5-minute job in Supabase (Database → Cron Jobs): it should call /api/cron/tick every 5 minutes." }
    : { group: "Reminders", label: "Reminder job", status: "fail", detail: `Last ran ${Math.round(mins / 1440)} days ago.`, fix: "Check the cron jobs in Supabase and Vercel, and that CRON_SECRET matches in both." });
  const [{ count: devices }, { count: mine }] = await Promise.all([
    db.from("push_subscriptions").select("id", { count: "exact", head: true }),
    db.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", adminUserId),
  ]);
  out.push((mine ?? 0) > 0
    ? { group: "Reminders", label: "Your phone", status: "ok", detail: `Notifications on for ${mine} of your devices (${devices ?? 0} devices in all).` }
    : { group: "Reminders", label: "Your phone", status: "warn", detail: "Notifications aren't on for any of your devices, so error and feedback alerts can't reach you.", fix: "Settings → Notifications → Turn on for this device, then Send a test." });

  // Admins.
  const ids = await adminUserIds();
  const listed = (process.env.ADMIN_EMAILS ?? "").split(",").filter((x) => x.trim()).length;
  out.push(ids.length >= listed ? { group: "Admins", label: "Admin accounts", status: "ok", detail: `${ids.length} of ${listed} admin emails have an account.` } : { group: "Admins", label: "Admin accounts", status: "warn", detail: `${ids.length} of ${listed} admin emails have an account yet.`, fix: "Sign in once with each admin email." });

  // Outside services (each with a short timeout; nothing secret is shown).
  const [rz, rzY, resend, gemini, release] = await Promise.all([
    has("RAZORPAY_KEY_ID") && has("RAZORPAY_KEY_SECRET") && has("RAZORPAY_PLAN_ID") ? razorpayPlan(process.env.RAZORPAY_PLAN_ID!) : null,
    has("RAZORPAY_KEY_ID") && has("RAZORPAY_PLAN_ID_YEARLY") ? razorpayPlan(process.env.RAZORPAY_PLAN_ID_YEARLY!) : null,
    has("RESEND_API_KEY") && has("EMAIL_FROM") ? resendDomain() : null,
    has("GEMINI_API_KEY") ? geminiKey() : null,
    latestRelease().catch(() => null),
  ]);
  if (rz) out.push({ group: "Payments", label: "Monthly plan", ...rz });
  if (rzY) out.push({ group: "Payments", label: "Yearly plan", ...rzY });
  else if (has("RAZORPAY_PLAN_ID")) out.push({ group: "Payments", label: "Yearly plan", status: "warn", detail: "Not set up (optional).", fix: "Create a yearly plan in Razorpay and set RAZORPAY_PLAN_ID_YEARLY and NEXT_PUBLIC_PLUS_PRICE_YEARLY." });
  if (rz && has("RAZORPAY_KEY_ID")) out.push(process.env.RAZORPAY_KEY_ID!.startsWith("rzp_live_")
    ? { group: "Payments", label: "Mode", status: "ok", detail: "Live keys: real payments." }
    : { group: "Payments", label: "Mode", status: "warn", detail: "Test keys: payments aren't real.", fix: "Switch to the live key, live plan and live webhook secret when you're ready to charge." });
  if (resend) out.push({ group: "Email", label: "Sending domain", ...resend });
  if (gemini) out.push({ group: "AI", label: "Your Gemini key", ...gemini });
  const { data: mode } = await db.from("app_settings").select("value").eq("key", "ai_access").maybeSingle();
  out.push({ group: "AI", label: "Who gets AI", status: "ok", detail: mode?.value === "plus" ? "Plus households only (and households with their own key)." : "Everyone, on your key." });
  out.push({ group: "AI", label: "Gemini billing", status: "warn", detail: "Can't be checked from here. On Google's free tier, prompts may be used to improve Google's products, which the privacy policy doesn't allow.", fix: "Before real users: Google AI Studio → Billing → set up a paid account for this key's project." });
  out.push(release
    ? { group: "Android app", label: "Download page", status: "ok", detail: `Version ${release.versionName} published ${release.publishedAt.slice(0, 10)}.` }
    : { group: "Android app", label: "Download page", status: "warn", detail: "No published APK yet.", fix: "Add PROD_SUPABASE_URL and PROD_SUPABASE_SERVICE_ROLE_KEY as GitHub secrets; the next merge publishes it." });
  return out;
}

async function razorpayPlan(id: string): Promise<Omit<Check, "group" | "label">> {
  try {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const r = await fetch(`https://api.razorpay.com/v1/plans/${encodeURIComponent(id)}`, { headers: { Authorization: `Basic ${auth}` }, cache: "no-store", signal: timeout(6000) });
    if (r.status === 401) return { status: "fail", detail: "Razorpay refused the keys.", fix: "Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are a matching pair (both test or both live)." };
    if (!r.ok) return { status: "fail", detail: `Razorpay couldn't find this plan (${r.status}).`, fix: "Copy the plan id (plan_…) from Razorpay → Subscriptions → Plans, in the same mode as the keys." };
    const p = (await r.json()) as { period: string; interval: number; item?: { amount: number; currency: string } };
    return { status: "ok", detail: `${p.item ? `${p.item.currency} ${(p.item.amount / 100).toFixed(0)}` : "?"} every ${p.interval > 1 ? `${p.interval} ` : ""}${p.period.replace(/ly$/, "").replace("dai", "day")}.` };
  } catch {
    return { status: "warn", detail: "Couldn't reach Razorpay just now." };
  }
}

async function resendDomain(): Promise<Omit<Check, "group" | "label">> {
  const domain = (process.env.EMAIL_FROM!.match(/@([^>\s]+)/)?.[1] ?? "").toLowerCase();
  try {
    const r = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, cache: "no-store", signal: timeout(6000) });
    if (r.status === 401 || r.status === 403) {
      // A "sending only" key can't list domains: that's fine, it just can't be checked.
      return { status: "ok", detail: `Key set for ${domain} (a sending-only key, so the domain's status can't be read; check Resend → Domains shows Verified).` };
    }
    if (!r.ok) return { status: "warn", detail: `Resend answered ${r.status}.` };
    const list = ((await r.json()) as { data?: { name: string; status: string }[] }).data ?? [];
    const d = list.find((x) => domain === x.name || domain.endsWith(`.${x.name}`));
    if (!d) return { status: "fail", detail: `${domain} isn't in your Resend account.`, fix: "Resend → Domains → add it, add the DNS records, Verify. Or fix EMAIL_FROM." };
    return d.status === "verified" ? { status: "ok", detail: `${d.name} is verified.` } : { status: "fail", detail: `${d.name} is ${d.status}.`, fix: "Add the DNS records Resend shows for the domain, then press Verify." };
  } catch {
    return { status: "warn", detail: "Couldn't reach Resend just now." };
  }
}

async function geminiKey(): Promise<Omit<Check, "group" | "label">> {
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(process.env.GEMINI_API_KEY!.trim())}`, { cache: "no-store", signal: timeout(6000) });
    if (r.ok) return { status: "ok", detail: "Google accepts the key." };
    return { status: "fail", detail: `Google refused the key (${r.status}).`, fix: "Make a new key in Google AI Studio and update GEMINI_API_KEY." };
  } catch {
    return { status: "warn", detail: "Couldn't reach Google just now." };
  }
}
