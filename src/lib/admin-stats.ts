import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { addDays } from "@/lib/dates";

/**
 * Numbers for the admin page: people, activity, features, devices and AI use. Counts and account
 * details only; nobody's health entries are ever read here.
 */
export async function adminStats(today: string) {
  const db = createAdminClient();
  const users: { id: string; email: string | null; created_at: string }[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const list = data?.users ?? [];
    users.push(...list.map((u) => ({ id: u.id, email: u.email ?? null, created_at: u.created_at })));
    if (list.length < 1000) break;
  }
  const monthStart = `${today.slice(0, 7)}-01`;
  const [profiles, households, members, modules, push, widgets, ai] = await Promise.all([
    db.from("profiles").select("id, display_name, last_seen_on, active_household_id"),
    db.from("households").select("id, name, created_at, plus_until"),
    db.from("household_members").select("household_id, user_id"),
    db.from("household_modules").select("module_key").eq("enabled", true),
    db.from("push_subscriptions").select("user_id"),
    db.from("widget_tokens").select("user_id"),
    db.from("ai_usage").select("household_id, input_tokens, output_tokens").gte("created_at", `${monthStart}T00:00:00Z`).limit(100000),
  ]);
  const prof = (profiles.data ?? []) as { id: string; display_name: string; last_seen_on: string | null; active_household_id: string | null }[];
  const seenWithin = (days: number) => prof.filter((p) => p.last_seen_on && p.last_seen_on >= addDays(today, -(days - 1))).length;
  const hh = (households.data ?? []) as { id: string; name: string; created_at: string; plus_until: string | null }[];
  const mem = (members.data ?? []) as { household_id: string; user_id: string }[];
  const size = new Map<string, number>();
  for (const m of mem) size.set(m.household_id, (size.get(m.household_id) ?? 0) + 1);
  const moduleCounts = new Map<string, number>();
  for (const m of (modules.data ?? []) as { module_key: string }[]) moduleCounts.set(m.module_key, (moduleCounts.get(m.module_key) ?? 0) + 1);
  const aiRows = (ai.data ?? []) as { household_id: string; input_tokens: number | null; output_tokens: number | null }[];
  // Sign-ups per week, last 8 weeks (Monday-based), oldest first.
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(monday, -7 * (7 - i)));
  const signups = weeks.map((w) => ({ week: w, n: users.filter((u) => u.created_at.slice(0, 10) >= w && u.created_at.slice(0, 10) <= addDays(w, 6)).length }));
  const byId = new Map(prof.map((p) => [p.id, p]));
  const hhName = new Map(hh.map((h) => [h.id, h.name]));
  return {
    users: users.length,
    active: { today: seenWithin(1), week: seenWithin(7), month: seenWithin(30) },
    households: hh.length,
    householdList: hh.map((h) => ({ id: h.id, name: h.name, plusUntil: h.plus_until && Date.parse(h.plus_until) > Date.now() ? h.plus_until.slice(0, 10) : null })).sort((a, b) => a.name.localeCompare(b.name)),
    plusHouseholds: hh.filter((h) => h.plus_until && Date.parse(h.plus_until) > Date.now()).length,
    couples: [...size.values()].filter((n) => n >= 2).length,
    signups,
    modules: [...moduleCounts.entries()].sort((a, b) => b[1] - a[1]),
    pushUsers: new Set(((push.data ?? []) as { user_id: string }[]).map((r) => r.user_id)).size,
    widgetUsers: new Set(((widgets.data ?? []) as { user_id: string }[]).map((r) => r.user_id)).size,
    ai: { calls: aiRows.length, households: new Set(aiRows.map((r) => r.household_id)).size, tokens: aiRows.reduce((a, r) => a + Number(r.input_tokens ?? 0) + Number(r.output_tokens ?? 0), 0) },
    recent: [...users].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50).map((u) => {
      const p = byId.get(u.id);
      return { id: u.id, email: u.email, name: p?.display_name ?? "", joined: u.created_at.slice(0, 10), lastSeen: p?.last_seen_on ?? null, household: p?.active_household_id ? hhName.get(p.active_household_id) ?? "" : "", householdId: p?.active_household_id ?? null };
    }),
  };
}
