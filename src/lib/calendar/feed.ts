import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { decryptSecret } from "@/lib/crypto";
import { hostAllowed } from "@/modules/calendar/url";
import { parseMeetings, type Meeting } from "@/modules/calendar/ics";

const MAX_BYTES = 6 * 1024 * 1024;
const TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; ics: string }>();

/** Fetches an ICS file with a size cap, a timeout, and no redirects off the allowlist. */
export async function fetchIcs(url: string): Promise<string> {
  let target = url;
  for (let hop = 0; hop < 3; hop++) {
    const u = new URL(target);
    if (u.protocol !== "https:" || !hostAllowed(u.hostname)) throw new Error("That link isn't an Outlook or Google calendar link.");
    const res = await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "text/calendar, text/plain;q=0.8, */*;q=0.1" }, cache: "no-store" });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("The calendar link redirected nowhere.");
      target = new URL(loc, target).toString();
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new Error("That calendar link no longer works. Publish it again in Outlook.");
    if (res.status === 401 || res.status === 403) throw new Error("Outlook refused the link. Your organisation may have switched off calendar publishing.");
    if (!res.ok) throw new Error(`The calendar server answered ${res.status}.`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new Error("That calendar is too large to read.");
    // Stream with a hard cap in case content-length is missing or wrong.
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Empty calendar.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error("That calendar is too large to read.");
      }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link didn't return a calendar file. Use the ICS link, not the HTML one.");
    return text;
  }
  throw new Error("Too many redirects.");
}

export type MeetingsResult = { connected: false } | { connected: true; meetings: Meeting[]; error: string | null };

/**
 * Meetings for one local day. `db` must already be limited to this person:
 * the web app passes the signed-in client, the widget API the admin client
 * with an explicit user id.
 */
export async function loadMeetings(db: SupabaseClient, userId: string, tz: string, date: string): Promise<MeetingsResult> {
  const { data } = await db.from("calendar_feeds").select("url_enc, last_error").eq("user_id", userId).maybeSingle();
  if (!data) return { connected: false };
  const hit = cache.get(userId);
  let ics = hit && Date.now() - hit.at < TTL_MS ? hit.ics : null;
  let error: string | null = null;
  if (!ics) {
    try {
      ics = await fetchIcs(decryptSecret((data as { url_enc: string }).url_enc));
      if (cache.size > 200) cache.clear();
      cache.set(userId, { at: Date.now(), ics });
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't read the calendar.";
      ics = hit?.ics ?? null; // stale beats nothing
    }
    const msg = error;
    if ((data as { last_error: string | null }).last_error !== msg || !msg) {
      after(async () => {
        await db.from("calendar_feeds").update({ last_error: msg, ...(msg ? {} : { last_synced_at: new Date().toISOString() }) }).eq("user_id", userId);
      });
    }
  }
  if (!ics) return { connected: true, meetings: [], error };
  try {
    return { connected: true, meetings: parseMeetings(ics, date, tz), error };
  } catch (e) {
    return { connected: true, meetings: [], error: e instanceof Error ? e.message : "Couldn't read the calendar." };
  }
}

export function forgetCalendar(userId: string) {
  cache.delete(userId);
}
