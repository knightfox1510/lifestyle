"use server";

import { revalidatePath } from "next/cache";
import { encryptSecret } from "@/lib/crypto";
import { fetchIcs, forgetCalendar } from "@/lib/calendar/feed";
import { getSession } from "@/lib/session";
import { parseMeetings } from "@/modules/calendar/ics";
import { normalizeFeedUrl } from "@/modules/calendar/url";
import { todayIn } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";

/** Checks the link really returns a calendar, then stores it encrypted. */
export async function connectCalendar(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const url = normalizeFeedUrl(String(form.get("url") ?? ""));
  if (!url) return { error: "Paste the ICS link from Outlook (it starts with https://outlook.office365.com/ and ends in .ics)." };
  const session = await getSession();
  let count = 0;
  try {
    const ics = await fetchIcs(url);
    count = parseMeetings(ics, todayIn(session.profile.timezone), session.profile.timezone).length;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't read that link." };
  }
  let enc: string;
  try {
    enc = encryptSecret(url);
  } catch {
    return { error: "The server isn't set up to store secrets yet (APP_ENCRYPTION_KEY)." };
  }
  const { error } = await session.supabase.from("calendar_feeds").upsert({ user_id: session.userId, url_enc: enc, last_error: null, last_synced_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { error: "Couldn't save the link." };
  forgetCalendar(session.userId);
  revalidatePath("/settings/calendar");
  revalidatePath("/");
  return { ok: true, message: `Connected. ${count} ${count === 1 ? "meeting" : "meetings"} today.` };
}

export async function disconnectCalendar(): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("calendar_feeds").delete().eq("user_id", session.userId);
  if (error) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  forgetCalendar(session.userId);
  revalidatePath("/settings/calendar");
  revalidatePath("/");
  return { ok: true };
}
