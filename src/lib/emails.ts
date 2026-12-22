import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/dates";
import { BRAND } from "@/lib/brand";
import { emailReady, layout, sendEmail } from "@/lib/email";

/** Resend's free plan sends 100 a day: stay under it. */
const PER_RUN = 90;

type Person = { id: string; email: string; created: string; name: string; lastSeen: string | null; household: string | null };

/** Which email (if any) someone gets today: welcome, a nudge after quiet days, or a monthly recap. Pure, for tests. */
export function pickEmail(p: Person, today: string, sent: Set<string>, now = Date.now()): { key: string; kind: "welcome" | "nudge" | "recap" } | null {
  const joined = p.created.slice(0, 10);
  const age = now - Date.parse(p.created);
  if (age >= 3_600_000 && joined >= addDays(today, -3) && !sent.has("welcome")) return { key: "welcome", kind: "welcome" };
  if (!p.household) return null;
  if (p.lastSeen && joined <= addDays(today, -4) && p.lastSeen <= addDays(today, -3) && p.lastSeen >= addDays(today, -14) && !sent.has(`nudge:${p.lastSeen}`)) return { key: `nudge:${p.lastSeen}`, kind: "nudge" };
  if (today.slice(8) === "01") {
    const month = addDays(today, -1).slice(0, 7);
    // For people who don't open the app much (not in the last week) but did use it last month or so.
    if (p.lastSeen && p.lastSeen < addDays(today, -7) && p.lastSeen >= addDays(today, -62) && !sent.has(`recap:${month}`)) return { key: `recap:${month}`, kind: "recap" };
  }
  return null;
}

/** Once a day: the emails that are due. Each goes once (email_log), never to anyone who switched emails off. */
export async function runEmails(today: string): Promise<{ emails: number }> {
  if (!emailReady()) return { emails: 0 };
  const db = createAdminClient();
  const users: { id: string; email: string; created_at: string }[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const list = data?.users ?? [];
    for (const u of list) if (u.email) users.push({ id: u.id, email: u.email, created_at: u.created_at });
    if (list.length < 1000) break;
  }
  const [{ data: profiles }, { data: off }, { data: logs }] = await Promise.all([
    db.from("profiles").select("id, display_name, last_seen_on, active_household_id"),
    db.from("notification_prefs").select("user_id").eq("emails", false),
    db.from("email_log").select("user_id, key").gte("sent_at", new Date(Date.now() - 70 * 86_400_000).toISOString()),
  ]);
  const prof = new Map(((profiles ?? []) as { id: string; display_name: string; last_seen_on: string | null; active_household_id: string | null }[]).map((p) => [p.id, p]));
  const skip = new Set(((off ?? []) as { user_id: string }[]).map((r) => r.user_id));
  const sentBy = new Map<string, Set<string>>();
  for (const l of (logs ?? []) as { user_id: string; key: string }[]) (sentBy.get(l.user_id) ?? sentBy.set(l.user_id, new Set()).get(l.user_id)!).add(l.key);
  // "welcome" is logged once forever; older logs aren't fetched, so look it up for recent sign-ups only.
  const recent = users.filter((u) => u.created_at.slice(0, 10) >= addDays(today, -3)).map((u) => u.id);
  if (recent.length) {
    const { data: w } = await db.from("email_log").select("user_id, key").eq("key", "welcome").in("user_id", recent);
    for (const l of (w ?? []) as { user_id: string; key: string }[]) (sentBy.get(l.user_id) ?? sentBy.set(l.user_id, new Set()).get(l.user_id)!).add(l.key);
  }
  let sent = 0;
  for (const u of users) {
    if (sent >= PER_RUN) break;
    if (skip.has(u.id)) continue;
    const p = prof.get(u.id);
    const person: Person = { id: u.id, email: u.email, created: u.created_at, name: p?.display_name || "there", lastSeen: p?.last_seen_on ?? null, household: p?.active_household_id ?? null };
    const pick = pickEmail(person, today, sentBy.get(u.id) ?? new Set());
    if (!pick) continue;
    // Claim it first, so two runs can't both send it.
    const { error } = await db.from("email_log").insert({ user_id: u.id, key: pick.key });
    if (error) continue;
    const mail = await compose(db, person, pick.kind, today);
    if (!mail) continue;
    if (await sendEmail(u.email, mail.subject, mail.body, u.id)) sent++;
    else await db.from("email_log").delete().eq("user_id", u.id).eq("key", pick.key);
  }
  return { emails: sent };
}

async function compose(db: ReturnType<typeof createAdminClient>, p: Person, kind: "welcome" | "nudge" | "recap", today: string) {
  const first = p.name.split(" ")[0];
  if (kind === "welcome") {
    return { subject: `Welcome to ${BRAND.name}, ${first}`, body: layout({ userId: p.id, heading: `Welcome, ${first}!`, paras: [
      "Three things that make Daybeat click in the first week:",
      "1. Put it on your phone's home screen (or install the Android app), so it opens like an app.",
      "2. Turn on reminders for medicines, water and an evening check-in: Settings → Notifications.",
      "3. Log by talking: tap Log and say “two rotis and dal” or “walked 30 minutes”.",
      "Anything confusing? Family → You → Help & feedback reaches us directly.",
    ], button: { label: "Open Daybeat", href: BRAND.site } }) };
  }
  if (kind === "nudge") {
    return { subject: "Your Daybeat is waiting", body: layout({ userId: p.id, heading: `Pick up where you left off, ${first}`, paras: [
      "It's been a few days. No streak guilt: one rest day a week never breaks it, and today is a fine day to start again.",
      "A ten-second start: log a glass of water, or close the day with how you feel.",
    ], button: { label: "Open Today", href: BRAND.site } }) };
  }
  const start = `${addDays(today, -1).slice(0, 7)}-01`;
  const [{ count: closed }, { count: meals }] = await Promise.all([
    db.from("day_closes").select("owner_id", { count: "exact", head: true }).eq("owner_id", p.id).gte("day", start).lt("day", today).not("closed_at", "is", null),
    db.from("food_entries").select("id", { count: "exact", head: true }).eq("owner_id", p.id).gte("eaten_at", `${start}T00:00:00Z`).lt("eaten_at", `${today}T00:00:00Z`),
  ]);
  const monthName = new Date(`${start}T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  return { subject: `Your ${monthName} in Daybeat`, body: layout({ userId: p.id, heading: `${monthName}, in short`, paras: [
    closed ? `You closed ${closed} ${closed === 1 ? "day" : "days"}${meals ? ` and logged ${meals} ${meals === 1 ? "meal" : "meals"}` : ""}.` : meals ? `You logged ${meals} ${meals === 1 ? "meal" : "meals"}.` : "A quiet month. That's fine.",
    "Your month-in-review card is in the app, with the highlights.",
  ], button: { label: "See your month", href: `${BRAND.site}/digest/wrap` } }) };
}
