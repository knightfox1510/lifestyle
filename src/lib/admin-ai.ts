import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURES, estimateUsd, type UsageRow } from "@/lib/ai/profile";
import { USD_INR } from "@/lib/ai/budget";

type Row = UsageRow & { user_id: string | null; household_id: string; feature: string; created_at: string; from_cache: boolean | null };

export const featureLabel = (k: string) => FEATURES[k]?.label ?? k.replace(/_/g, " ");

/** One month of AI use across the app: by person, by feature and by day, with the estimated cost (₹). */
export async function adminAiUsage(month: string, userFilter?: string) {
  const db = createAdminClient();
  const start = `${month}-01T00:00:00Z`;
  const [y, m] = month.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 1)).toISOString();
  const rows: Row[] = [];
  // PostgREST returns at most 1,000 rows a request: page through.
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await db.from("ai_usage").select("user_id, household_id, feature, model, input_tokens, output_tokens, thinking_tokens, cached_tokens, search_queries, batch, from_cache, created_at").gte("created_at", start).lt("created_at", end).order("created_at").range(from, from + 999);
    if (error || !data?.length) break;
    rows.push(...(data as Row[]));
    if (data.length < 1000) break;
  }
  const [{ data: hh }, { data: prof }] = await Promise.all([
    db.from("households").select("id, name, has_custom_ai_key"),
    db.from("profiles").select("id, display_name"),
  ]);
  const ownKey = new Set(((hh ?? []) as { id: string; has_custom_ai_key: boolean }[]).filter((h) => h.has_custom_ai_key).map((h) => h.id));
  const hhName = new Map(((hh ?? []) as { id: string; name: string }[]).map((h) => [h.id, h.name]));
  const name = new Map(((prof ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
  const emails = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    for (const u of data?.users ?? []) if (u.email) emails.set(u.id, u.email);
    if ((data?.users.length ?? 0) < 1000) break;
  }

  const inr = (r: Row) => (r.from_cache ? 0 : estimateUsd(r) * USD_INR);
  const tokens = (r: Row) => (r.from_cache ? 0 : Number(r.input_tokens ?? 0) + Number(r.output_tokens ?? 0) + Number(r.thinking_tokens ?? 0));
  type Agg = { calls: number; cached: number; tokens: number; inr: number; ownInr: number };
  const blank = (): Agg => ({ calls: 0, cached: 0, tokens: 0, inr: 0, ownInr: 0 });
  const add = (a: Agg, r: Row) => {
    a.calls++;
    if (r.from_cache) a.cached++;
    a.tokens += tokens(r);
    if (ownKey.has(r.household_id)) a.ownInr += inr(r); else a.inr += inr(r);
  };

  const total = blank();
  const byUser = new Map<string, Agg & { features: Map<string, Agg>; household: string }>();
  const byFeature = new Map<string, Agg & { users: Set<string> }>();
  const byDay = new Map<string, Agg>();
  for (const r of rows) {
    const uid = r.user_id ?? "(deleted account)";
    add(total, r);
    const u = byUser.get(uid) ?? byUser.set(uid, { ...blank(), features: new Map(), household: hhName.get(r.household_id) ?? "" }).get(uid)!;
    add(u, r);
    add(u.features.get(r.feature) ?? u.features.set(r.feature, blank()).get(r.feature)!, r);
    const f = byFeature.get(r.feature) ?? byFeature.set(r.feature, { ...blank(), users: new Set() }).get(r.feature)!;
    add(f, r);
    f.users.add(uid);
    const d = r.created_at.slice(0, 10);
    add(byDay.get(d) ?? byDay.set(d, blank()).get(d)!, r);
  }
  const cost = (a: Agg) => a.inr + a.ownInr;
  const users = [...byUser.entries()].map(([id, a]) => ({
    id, name: name.get(id) ?? "", email: emails.get(id) ?? "", household: a.household, ownKey: false,
    calls: a.calls, cached: a.cached, tokens: a.tokens, inr: a.inr, ownInr: a.ownInr,
    features: [...a.features.entries()].map(([k, v]) => ({ key: k, label: featureLabel(k), calls: v.calls, tokens: v.tokens, inr: v.inr + v.ownInr })).sort((p, q) => q.inr - p.inr || q.calls - p.calls),
  })).sort((p, q) => cost(q) - cost(p) || q.calls - p.calls);
  const days = Number(new Date(Date.UTC(y, m, 0)).getUTCDate());
  return {
    month,
    total,
    activeUsers: byUser.size,
    users,
    features: [...byFeature.entries()].map(([k, a]) => ({ key: k, label: featureLabel(k), calls: a.calls, cached: a.cached, users: a.users.size, inr: a.inr + a.ownInr, perCall: a.calls - a.cached ? (a.inr + a.ownInr) / (a.calls - a.cached) : 0 })).sort((p, q) => q.inr - p.inr || q.calls - p.calls),
    days: Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, "0")}`; const a = byDay.get(d); return { date: d, inr: a ? cost(a) : 0, calls: a?.calls ?? 0 }; }),
    selected: userFilter ? users.find((u) => u.id === userFilter) ?? null : null,
  };
}
