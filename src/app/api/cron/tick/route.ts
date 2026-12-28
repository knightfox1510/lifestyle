import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runReminders } from "@/lib/reminders";
import { runFamilyDoseAlerts, runWatchAlerts } from "@/lib/family-alerts";
import { cleanupFoodPhotos } from "@/lib/photo-cleanup";
import { runEmails } from "@/lib/emails";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAppError } from "@/lib/error-log";

export const maxDuration = 60;

function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = request.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/** A part of the job that crashed: recorded (and the admins told), and the rest still runs. */
const failed = (what: string) => async (e: unknown) => {
  await logAppError({ source: "server", path: "cron/tick", message: `${what} failed: ${e instanceof Error ? e.message : String(e)}` });
  return 0;
};

/**
 * Sends due reminders. Call every 5 minutes (Supabase pg_cron + pg_net, or
 * Vercel Cron on Pro) with `Authorization: Bearer <CRON_SECRET>`. Safe to call
 * more often: every notification is sent at most once.
 */
async function handle(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  // A heartbeat for /admin/health: when the job last ran.
  await createAdminClient().from("app_settings").upsert({ key: "last_tick", value: now.toISOString(), updated_at: now.toISOString() }).then(() => null, () => null);
  const summary = await runReminders(now);
  // Family heads-ups for doses still unmarked (only for people who turned it on).
  const familyAlerts = await runFamilyDoseAlerts(createAdminClient(), now).catch(failed("family dose alerts"));
  // Family alerts set on chosen items ("Alert family" on a medicine, supplement or test).
  const watchAlerts = await runWatchAlerts(createAdminClient(), now).catch(failed("watch alerts"));
  // Once a night (around 03:00–03:35 UTC, which the daily Vercel cron and the 5-minute job both hit): tidy unused meal photos.
  let photosRemoved = 0;
  let emails = 0;
  if (now.getUTCHours() === 3 && now.getUTCMinutes() < 35) {
    photosRemoved = await cleanupFoodPhotos(createAdminClient(), now).catch(failed("photo cleanup"));
    // Welcome, quiet-days and monthly emails, around 9 in the morning in India. Each goes once, so a second run in the window sends nothing.
    emails = (await runEmails(now.toISOString().slice(0, 10)).catch(async (e) => ({ emails: await failed("emails")(e) }))).emails;
  }
  return NextResponse.json({ ok: true, ...summary, familyAlerts, watchAlerts, photosRemoved, emails });
}

export const GET = handle;
export const POST = handle;
